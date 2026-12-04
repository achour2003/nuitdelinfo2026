import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ERA_RULES } from '../../shared/catalog';
import type { LogEntry } from '../../shared/types';
import { buildApp } from '../src/app';
import { Database } from '../src/db/database';
import { component, exhibits, honestGame, snap, T0 } from './game-fixtures';

let app: FastifyInstance;

beforeEach(async () => {
  let clock = T0.getTime();
  ({ app } = await buildApp({
    db: await Database.open(':memory:'),
    config: { corsOrigins: [] },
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

  it('refuses a forged jump with 409, logs it, counts it, and shows the player as blocked', async () => {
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
    const metrics = (await app.inject({ method: 'GET', url: '/metrics' })).body;
    expect(metrics).toMatch(/museum_anticheat_findings_total\{rule="jump-without-component",verdict="rejected"\} 1/);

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
      config: { corsOrigins: [], adminToken: 'secret-token' },
    });
    expect((await guarded.app.inject({ method: 'GET', url: '/players' })).statusCode).toBe(401);
    expect((await guarded.app.inject({ method: 'GET', url: '/anticheat?token=secret-token' })).statusCode).toBe(200);
    await guarded.app.close();
  });
});
