import { describe, expect, it } from 'vitest';
import { ERA_RULES } from '../../shared/catalog';
import type { ProgressSnapshot, ScoreSubmission } from '../../shared/types';
import {
  CHEAT_RULES,
  judgeScore,
  judgeSnapshot,
  MAX_BREAKOUT_SCORE,
  MIN_WINNING_SCORE,
  minimumHumanMs,
  type RunState,
} from '../src/game/referee';
import { at, component, exhibits, honestGame, snap, T0 } from './game-fixtures';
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
