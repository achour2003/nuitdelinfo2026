import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { Database } from '../src/db/database';
import { seedDemo } from '../src/demo/seed';
import { LogService } from '../src/logging/logService';
import { computeStats } from '../src/logging/stats';

describe('demo seed', () => {
  it('tells the "it crashed yesterday" story through the real pipeline', async () => {
    const now = new Date(2026, 11, 4, 10, 30);
    const service = new LogService(await Database.open(':memory:'), () => now);
    const summary = seedDemo(service, now);

    expect(summary.entries).toBeGreaterThan(100);
    expect(new Date(summary.incidentAt)).toEqual(new Date(2026, 11, 3, 15, 47));

    const issues = service.issues.list({ limit: 500 });
    const byTitle = (text: string) => issues.find((i) => i.title.includes(text))!;

    expect(byTitle('WebGL context lost')).toMatchObject({ sessions: 11, status: 'open', diagnosis: { ruleId: 'scene.webgl-lost', owner: 'Amine' } });
    expect(byTitle('smartphone.glb').diagnosis.ruleId).toBe('scene.asset-missing');
    expect(byTitle('database is locked').diagnosis.ruleId).toBe('db.locked');
    expect(byTitle('timed out').diagnosis.owner).toBe('Oussama');
    expect(byTitle('rate_limit')).toMatchObject({ status: 'acknowledged' });
    expect(byTitle('ChunkLoadError')).toMatchObject({ status: 'open', regressed: true, count: 6 });
    expect(byTitle('bricks').diagnosis.ruleId).toBe('frontend.null-access');

    const stats = computeStats(service, 168, now);
    const spikeHours = stats.spikes.map((s) => new Date(s).getHours());
    expect(spikeHours).toContain(15);
    expect(stats.components.find((c) => c.component === 'frontend.minigame')?.status).toBe('degraded');

    // A frontend 500 and the backend DB error share a request id: the console can join them.
    const db = service.logs.query({ component: 'backend.db', limit: 1 })[0];
    expect(service.logs.query({ q: 'API POST /score' }).some((e) => e.context?.requestId === db.requestId)).toBe(true);
  });

  it('is deterministic', async () => {
    const now = new Date(2026, 11, 4, 10, 30);
    const run = async () => {
      const service = new LogService(await Database.open(':memory:'), () => now);
      seedDemo(service, now);
      return service.logs.query({ limit: 5 }).map((e) => [e.message, e.sessionId]);
    };
    expect(await run()).toEqual(await run());
  });
});

describe('Chronoscope console files', () => {
  it('serves the console with a strict content security policy', async () => {
    const { app } = await buildApp({
      db: await Database.open(':memory:'),
      config: { corsOrigins: [], enableDebugRoutes: false },
    });
    const page = await app.inject({ method: 'GET', url: '/admin/' });
    expect(page.statusCode).toBe(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.headers['content-security-policy']).toContain("script-src 'self'");
    expect(page.body).toContain('Chronoscope');

    expect((await app.inject({ method: 'GET', url: '/admin/logs' })).body).toContain('Chronoscope');
    expect((await app.inject({ method: 'GET', url: '/admin' })).headers.location).toBe('/admin/');
    expect((await app.inject({ method: 'GET', url: '/admin/console.js' })).headers['content-type']).toContain('javascript');
    expect((await app.inject({ method: 'GET', url: '/admin/console.css' })).headers['content-type']).toContain('css');
    expect((await app.inject({ method: 'GET', url: '/admin/..%2Fsrc%2Fserver.ts' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/admin/secret.txt' })).statusCode).toBe(404);
    await app.close();
  });

  it('never injects HTML from log data', async () => {
    const { readFile } = await import('node:fs/promises');
    const source = await readFile(new URL('../admin/console.js', import.meta.url), 'utf8');
    expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  });
});
