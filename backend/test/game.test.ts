import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ERA_IDS, ERA_RULES, type EraId } from '../../shared/catalog';
import type { LogEntry, ProgressSnapshot, ScoreSubmission } from '../../shared/types';
import { buildApp } from '../src/app';
import { Database } from '../src/db/database';
import {
  CHEAT_RULES,
  judgeScore,
  judgeSnapshot,
  MAX_BREAKOUT_SCORE,
  MIN_WINNING_SCORE,
  minimumHumanMs,
  type RunState,
} from '../src/game/referee';
import { diagnose } from '../src/logging/diagnose';

const T0 = new Date('2026-12-04T10:00:00Z');
const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);
const component = (index: number) => ERA_RULES[index].component.id;
const exhibits = (index: number, count = 3) => ERA_RULES[index].exhibits.slice(0, count);

const snap = (era: EraId, discovered: string[] = [], componentsEarned: string[] = [], aiEnabled = true): ProgressSnapshot => ({
  currentEra: era,
  discovered,
  componentsEarned,
  aiEnabled,
});

/** The snapshots a real player sends through a whole game, in order. */
function honestGame(): ProgressSnapshot[] {
  const steps: ProgressSnapshot[] = [snap('e2006')];
  const discovered: string[] = [];
  const components: string[] = [];
  ERA_RULES.forEach((era, index) => {
    for (const id of exhibits(index)) {
      discovered.push(id);
      steps.push(snap(era.id, [...discovered], [...components]));
    }
    components.push(era.component.id);
    steps.push(snap(era.id, [...discovered], [...components]));
    if (index < ERA_RULES.length - 1) steps.push(snap(ERA_IDS[index + 1], [...discovered], [...components]));
  });
  return steps;
}

/** Plays snapshots through the referee, `gap` seconds apart; returns every judgement. */
function play(steps: ProgressSnapshot[], gap = 20, start?: RunState) {
  let state = start;
  return steps.map((step, i) => {
    const judgement = judgeSnapshot(state, 'p1', step, at(i * gap));
    state = judgement.next;
    return judgement;
  });
}

const rules = (judgement: { findings: { rule: string }[] }) => judgement.findings.map((f) => f.rule);

/** A verified run in `era` with its puzzle prerequisites met. */
function runIn(index: number, extra: Partial<RunState> = {}): RunState {
  const discovered = ERA_RULES.slice(0, index + 1).flatMap((_, i) => exhibits(i));
  return {
    playerId: 'p1',
    eraIndex: index,
    discovered,
    components: ERA_RULES.slice(0, index).map((e) => e.component.id),
    aiEnabled: true,
    wins: index > 0 ? ['e2006'] : [],
    verified: true,
    firstSeen: T0.toISOString(),
    lastSeen: T0.toISOString(),
    ...extra,
  };
}

describe('referee: an honest game', () => {
  it('accepts every move of a full run and traces it', () => {
    const steps = honestGame();
    let state: RunState | undefined;
    const kinds: string[] = [];
    steps.forEach((step, i) => {
      // The Casse-Temps win reaches the server just before the component does.
      if (step.componentsEarned.includes(component(0)) && !state?.wins.includes('e2006')) {
        state = judgeScore(state, 'p1', { game: 'casse-temps', era: 'e2006', score: 1250, won: true }, at(i * 20 - 1)).next;
      }
      const judgement = judgeSnapshot(state, 'p1', step, at(i * 20));
      expect(judgement.verdict, `step ${i}: ${rules(judgement).join(', ')}`).toBe('ok');
      kinds.push(...judgement.moves.map((m) => m.kind));
      state = judgement.next;
    });
    expect(kinds[0]).toBe('start');
    expect(kinds.filter((k) => k === 'discover')).toHaveLength(12);
    expect(kinds.filter((k) => k === 'earn')).toHaveLength(4);
    expect(kinds.filter((k) => k === 'jump')).toHaveLength(3);
    expect(kinds.at(-1)).toBe('finish');
    expect(state).toMatchObject({ verified: true, eraIndex: 3 });
    expect(state?.finishedAt).toBeDefined();
  });

  it('records nothing for a repeated sync, and notes settings changes', () => {
    const [first, again, ai] = play([snap('e2006'), snap('e2006'), snap('e2006', [], [], false)]);
    expect(first.moves.map((m) => m.kind)).toEqual(['start']);
    expect(again.moves).toEqual([]);
    expect(ai.moves).toMatchObject([{ kind: 'settings', subject: 'AI off', verdict: 'ok' }]);
  });

  it('treats "restart" as a new run, not a rollback', () => {
    const judgements = play([...honestGame().slice(0, 5), snap('e2006')]);
    const reset = judgements.at(-1)!;
    expect(reset.verdict).toBe('ok');
    expect(reset.moves.map((m) => m.kind)).toEqual(['reset']);
    expect(reset.next).toMatchObject({ discovered: [], components: [], verified: true });
  });

  it('knows how long a human needs', () => {
    expect(minimumHumanMs({ eraIndex: 0, discovered: [], components: [] })).toBe(0);
    expect(minimumHumanMs(runIn(1))).toBeGreaterThan(minimumHumanMs(runIn(0)));
  });
});

describe('referee: impossible moves are refused', () => {
  it('a jump to 2036 without components (edited localStorage)', () => {
    const [, cheat] = play([snap('e2006'), snap('e2036')]);
    expect(cheat.verdict).toBe('rejected');
    expect(rules(cheat)).toEqual([CHEAT_RULES.jumpWithoutComponent.id]);
    expect(cheat.findings[0].detail).toBe('In e2036 without chrono-coil (e2006), sync-crystal (e2016), neural-core (e2026).');
    expect(cheat.next.eraIndex).toBe(0);
  });

  it('a component from an era not reached, and one earned without discoveries', () => {
    const [, ahead] = play([snap('e2006'), snap('e2006', exhibits(0), [component(1)])]);
    expect(rules(ahead)).toContain(CHEAT_RULES.componentAhead.id);

    const [, early] = play([snap('e2006'), snap('e2006', exhibits(0, 2), [component(0)])]);
    expect(rules(early)).toContain(CHEAT_RULES.puzzleWithoutDiscoveries.id);
    expect(early.moves.find((m) => m.kind === 'earn')?.verdict).toBe('rejected');
  });

  it('exhibits from the future and ids that do not exist', () => {
    const [, future] = play([snap('e2006'), snap('e2006', ['fusion'])]);
    expect(rules(future)).toEqual([CHEAT_RULES.futureExhibit.id]);
    expect(future.moves).toMatchObject([{ kind: 'discover', subject: 'fusion', verdict: 'rejected' }]);

    const [, unknown] = play([snap('e2006'), snap('e2006', ['flux-capacitor'], ['temporal-coil'])]);
    expect(rules(unknown)).toContain(CHEAT_RULES.unknownId.id);
  });

  it('keeps refusing while the forged state persists, and keeps the last legal state', () => {
    const judgements = play([snap('e2006', exhibits(0, 1)), snap('e2036'), snap('e2036')]);
    expect(judgements.slice(1).map((j) => j.verdict)).toEqual(['rejected', 'rejected']);
    expect(judgements[2].next.discovered).toEqual(exhibits(0, 1));
  });

  it('a forged first contact is refused too', () => {
    const judgement = judgeSnapshot(undefined, 'p9', snap('e2026'), T0);
    expect(judgement.verdict).toBe('rejected');
    expect(judgement.next).toMatchObject({ eraIndex: 0, verified: false });
  });
});

describe('referee: unlikely moves are flagged, not refused', () => {
  it('a run faster than any human', () => {
    const judgements = play(honestGame().slice(0, 5), 0.2);
    const flagged = judgements.find((j) => rules(j).includes(CHEAT_RULES.tooFast.id));
    expect(flagged?.verdict).toBe('suspicious');
    expect(flagged?.findings[0].detail).toMatch(/a human needs at least/);
  });

  it('two eras in one update', () => {
    const oneEra = judgeSnapshot(runIn(1), 'p1', snap('e2026', runIn(2).discovered, [component(0), component(1)]), at(600));
    expect(oneEra.verdict).toBe('ok');

    const skip = judgeSnapshot(runIn(0), 'p1', snap('e2026', runIn(2).discovered, [component(0), component(1)]), at(600));
    expect(skip.verdict).toBe('suspicious');
    expect(rules(skip)).toContain(CHEAT_RULES.eraSkip.id);
    expect(skip.moves.filter((m) => m.kind === 'jump')).toHaveLength(2);
  });

  it('a lost save (rollback) without restart', () => {
    const judgement = judgeSnapshot(runIn(1), 'p1', snap('e2006', exhibits(0)), at(600));
    expect(judgement.verdict).toBe('suspicious');
    expect(judgement.moves).toMatchObject([{ kind: 'rollback', subject: 'e2016 → e2006', verdict: 'suspicious' }]);
  });

  it('first contact with an advanced run cannot be verified', () => {
    const judgement = judgeSnapshot(undefined, 'p1', snap('e2016', runIn(1).discovered, [component(0)]), T0);
    expect(judgement.verdict).toBe('suspicious');
    expect(judgement.moves).toMatchObject([{ kind: 'resume', findings: [{ rule: CHEAT_RULES.noHistory.id }] }]);
    expect(judgement.next.verified).toBe(false);
  });

  it('a Casse-Temps component the server never saw won', () => {
    const judgement = judgeSnapshot(runIn(0), 'p1', snap('e2006', exhibits(0), [component(0)]), at(600));
    expect(judgement.verdict).toBe('suspicious');
    expect(judgement.moves).toMatchObject([{ kind: 'earn', subject: component(0), findings: [{ rule: CHEAT_RULES.winNotSeen.id }] }]);
  });
});

describe('referee: Casse-Temps scores', () => {
  const round = (score: number, won = true, extra: Partial<ScoreSubmission> = {}): ScoreSubmission => ({
    game: 'casse-temps',
    era: 'e2006',
    score,
    won,
    ...extra,
  });

  it('accepts a real win and remembers it', () => {
    const judgement = judgeScore(runIn(0), 'p1', round(1250, true, { durationMs: 95_000 }), at(600));
    expect(judgement.verdict).toBe('ok');
    expect(judgement.next.wins).toEqual(['e2006']);
    expect(judgement.moves).toMatchObject([{ kind: 'score', subject: '1250 pts, won' }]);
    expect(judgeScore(runIn(0), 'p1', round(0, false), at(600)).verdict).toBe('ok');
  });

  it('refuses scores the engine cannot produce', () => {
    expect(rules(judgeScore(runIn(0), 'p1', round(1255), T0))).toEqual([CHEAT_RULES.impossibleScore.id]);
    expect(rules(judgeScore(runIn(0), 'p1', round(MAX_BREAKOUT_SCORE + 10), T0))).toEqual([CHEAT_RULES.impossibleScore.id]);
    expect(rules(judgeScore(runIn(0), 'p1', round(MIN_WINNING_SCORE - 10), T0))).toEqual([CHEAT_RULES.winScoreTooLow.id]);
    expect(rules(judgeScore(runIn(1), 'p1', round(900, true, { era: 'e2016' }), T0))).toContain(CHEAT_RULES.wrongGame.id);
    const forged = judgeScore(runIn(0), 'p1', round(0), T0);
    expect(forged.verdict).toBe('rejected');
    expect(forged.next.wins).toEqual([]);
  });

  it('flags wins that are too quick, in the wrong era, or before the exhibits', () => {
    expect(rules(judgeScore(runIn(0), 'p1', round(900, true, { durationMs: 3_000 }), T0))).toEqual([CHEAT_RULES.tooFast.id]);
    expect(rules(judgeScore(runIn(1), 'p1', round(900), T0))).toEqual([CHEAT_RULES.wrongEra.id]);
    const early = judgeScore(runIn(0, { discovered: [] }), 'p1', round(900), T0);
    expect(early).toMatchObject({ verdict: 'suspicious', findings: [{ rule: CHEAT_RULES.puzzleWithoutDiscoveries.id, verdict: 'suspicious' }] });
  });
});

describe('referee playbook', () => {
  it('diagnoses every rule from its log message', () => {
    for (const rule of Object.values(CHEAT_RULES)) {
      const diagnosis = diagnose({ component: 'backend.anticheat', message: `Suspicious move: ${rule.id}`, context: { rule: rule.id } });
      expect(diagnosis.ruleId).toBe(`anticheat.${rule.id}`);
      expect(diagnosis.owner).toBe('Abdelhamid');
    }
  });
});

// ---------- over HTTP ----------

let app: FastifyInstance;

beforeEach(async () => {
  let clock = T0.getTime();
  ({ app } = await buildApp({
    db: await Database.open(':memory:'),
    config: { corsOrigins: [], enableDebugRoutes: false },
    // Each request is 30 s after the previous one: a calm human pace.
    now: () => new Date((clock += 30_000)),
  }));
});
afterEach(() => app.close());

const post = (url: string, payload: object, headers: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url, payload, headers });

describe('game routes', () => {
  it('lists the four components', async () => {
    const components = (await app.inject({ method: 'GET', url: '/components' })).json();
    expect(components.map((c: { id: string }) => c.id)).toEqual(ERA_RULES.map((e) => e.component.id));
  });

  it('accepts the exact payload the frontend sends today, identified by header', async () => {
    const headers = { 'x-player-id': 'player-abc123' };
    const res = await post('/progress', { currentEra: 'e2006', componentsEarned: [], aiEnabled: true, discovered: [] }, headers);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ verdict: 'ok', player: { playerId: 'player-abc123', currentEra: 'e2006', trust: 'clean', verified: true } });
    expect((await app.inject({ method: 'GET', url: '/progress/player-abc123' })).json()).toMatchObject({ moves: 1 });
  });

  it('falls back to the session id, then to an anonymous id', async () => {
    const bySession = (await post('/progress', snap('e2006'), { 'x-session-id': 'sess-12345678' })).json();
    expect(bySession.player.playerId).toBe('sess-12345678');
    const anonymous = (await post('/progress', snap('e2006'))).json();
    expect(anonymous.player.playerId).toMatch(/^anon-[0-9a-f]{10}$/);
    expect((await post('/progress/p-7', snap('e2006'))).json().player.playerId).toBe('p-7');
  });

  it('refuses a forged jump with 409, logs it as an issue with a diagnosis, and shows the player as blocked', async () => {
    const headers = { 'x-player-id': 'cheater-01', 'x-session-id': 'sess-cheat001' };
    await post('/progress', snap('e2006'), headers);
    const res = await post('/progress', snap('e2036', [], []), headers);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ verdict: 'rejected', player: { currentEra: 'e2006', trust: 'blocked', rejected: 3 } });

    const entries: LogEntry[] = (await app.inject({ method: 'GET', url: '/logs?component=backend.anticheat' })).json();
    expect(entries[0]).toMatchObject({
      level: 'warn',
      message: 'Refused move: jump-without-component',
      sessionId: 'sess-cheat001',
      context: { playerId: 'cheater-01', move: 'jump' },
    });
    const issues = (await app.inject({ method: 'GET', url: '/issues?component=backend.anticheat' })).json();
    expect(issues[0].diagnosis).toMatchObject({ ruleId: 'anticheat.jump-without-component', owner: 'Abdelhamid' });

    const blocked = (await app.inject({ method: 'GET', url: '/players?trust=blocked' })).json();
    expect(blocked.map((p: { playerId: string }) => p.playerId)).toEqual(['cheater-01']);
    expect((await app.inject({ method: 'GET', url: '/players?trust=clean' })).json()).toEqual([]);

    const detail = (await app.inject({ method: 'GET', url: '/players/cheater-01' })).json();
    expect(detail.trace.map((m: { kind: string; verdict: string }) => `${m.kind}:${m.verdict}`)).toEqual(['start:ok', 'jump:rejected', 'jump:rejected', 'jump:rejected']);
    expect((await app.inject({ method: 'GET', url: '/players/nobody' })).statusCode).toBe(404);
  });

  it('scores: refuses a forged win with 422, keeps the leaderboard clean', async () => {
    const headers = { 'x-player-id': 'p-scores' };
    await post('/progress', snap('e2006'), headers);
    await post('/progress', snap('e2006', exhibits(0)), headers);

    const real = await post('/score', { game: 'casse-temps', score: 1250, won: true, era: 'e2006' }, headers);
    expect(real.statusCode).toBe(201);
    expect(real.json()).toMatchObject({ verdict: 'ok', entry: { score: 1250, verdict: 'ok', playerId: 'p-scores' } });

    const forged = await post('/score', { game: 'casse-temps', score: 999_990, won: true, era: 'e2006' }, headers);
    expect(forged.statusCode).toBe(422);
    expect(forged.json().findings[0].rule).toBe('impossible-score');

    await post('/score', { game: 'casse-temps', score: 600, won: true, era: 'e2006', durationMs: 2_000 }, headers);
    const top = (await app.inject({ method: 'GET', url: '/score?era=e2006' })).json();
    expect(top.map((s: { score: number }) => s.score)).toEqual([1250]);

    // The won round was seen, so claiming the component is clean.
    const earned = await post('/progress', snap('e2006', exhibits(0), [component(0)]), headers);
    expect(earned.json()).toMatchObject({ verdict: 'ok' });
  });

  it('summarises the referee for the console and logs the 2046 ending once', async () => {
    const headers = { 'x-player-id': 'p-ok' };
    for (const step of honestGame()) {
      if (step.componentsEarned.length === 1 && step.currentEra === 'e2006') {
        await post('/score', { game: 'casse-temps', score: 700, won: true, era: 'e2006' }, headers);
      }
      expect((await post('/progress', step, headers)).statusCode).toBe(200);
    }
    await post('/progress', honestGame().at(-1)!, headers);
    await post('/progress', snap('e2036'), { 'x-player-id': 'p-bad' });

    const logs: LogEntry[] = (await app.inject({ method: 'GET', url: '/logs?component=backend.progress' })).json();
    expect(logs).toHaveLength(1);

    const summary = (await app.inject({ method: 'GET', url: '/anticheat?hours=24' })).json();
    expect(summary).toMatchObject({ players: 2, flagged: 1, blocked: 1 });
    expect(summary.rules.find((r: { id: string }) => r.id === 'jump-without-component').count).toBe(1);
    expect(summary.recent[0]).toMatchObject({ playerId: 'p-bad', verdict: 'rejected' });
    expect((await app.inject({ method: 'GET', url: '/players/p-ok' })).json()).toMatchObject({ finished: true, trust: 'clean', verified: true });
  });

  it('validates bodies and ids', async () => {
    expect((await post('/progress', { currentEra: '2006', discovered: [], componentsEarned: [] })).statusCode).toBe(400);
    expect((await post('/score', { score: 10 })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/progress/bad%20id' })).statusCode).toBe(400);
  });
});

describe('admin guard on referee routes', () => {
  it('needs the token when one is set', async () => {
    const guarded = await buildApp({
      db: await Database.open(':memory:'),
      config: { corsOrigins: [], enableDebugRoutes: false, adminToken: 'secret-token' },
    });
    expect((await guarded.app.inject({ method: 'GET', url: '/players' })).statusCode).toBe(401);
    expect((await guarded.app.inject({ method: 'GET', url: '/anticheat?token=secret-token' })).statusCode).toBe(200);
    await guarded.app.close();
  });
});
