import Fastify from 'fastify';
import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { Database } from '../src/db/database';
import { mirrorToStdout, stdoutComponent, stdoutLogger } from '../src/http/ops';
import { LogService } from '../src/logging/logService';

describe('stdout logs for Loki (docs/devops.md §5)', () => {
  it('names components the way the dashboards group them', () => {
    expect(stdoutComponent('backend.ai')).toBe('ai');
    expect(stdoutComponent('backend.anticheat')).toBe('anticheat');
    expect(stdoutComponent('frontend.scene')).toBe('frontend:scene');
    expect(stdoutComponent('frontend')).toBe('frontend');
  });

  it('writes one JSON line per stored entry, with a text level and an ISO time', async () => {
    const lines: Record<string, unknown>[] = [];
    const stream = new Writable({
      write(chunk, _encoding, done) {
        lines.push(JSON.parse(String(chunk)));
        done();
      },
    });
    const app = Fastify({ logger: { ...(stdoutLogger('info') as object), stream } });
    const service = new LogService(await Database.open(':memory:'));
    mirrorToStdout(app, service);

    service.record({ level: 'error', component: 'frontend.3d', message: 'Babylon engine failed', sessionId: 'sess-12345678', context: { era: 'e2016' } });
    service.record({ level: 'warn', component: 'backend.anticheat', message: 'Refused move: era-skip', requestId: 'req-1' });

    expect(lines[0]).toMatchObject({ level: 'error', component: 'frontend:3d', msg: 'Babylon engine failed', sessionId: 'sess-12345678', context: { era: 'e2016' } });
    expect(lines[0].fingerprint).toMatch(/^[0-9a-f]{12}$/);
    expect(String(lines[0].time)).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    expect(lines[1]).toMatchObject({ level: 'warn', component: 'anticheat', reqId: 'req-1' });
    await app.close();
  });
});

describe('GET /metrics (Prometheus)', () => {
  it('exposes request latency, stored entries and referee findings', async () => {
    const { app } = await buildApp({ db: await Database.open(':memory:'), config: { corsOrigins: [], enableDebugRoutes: false } });
    await app.inject({ method: 'GET', url: '/health' });
    await app.inject({ method: 'GET', url: '/no-such-page' });
    await app.inject({ method: 'POST', url: '/logs', payload: { level: 'error', component: 'frontend.scene', message: 'glTF failed' } });
    await app.inject({ method: 'POST', url: '/progress', headers: { 'x-player-id': 'p-metrics' }, payload: { currentEra: 'e2036', discovered: [], componentsEarned: [] } });

    const res = await app.inject({ method: 'GET', url: '/metrics' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.body).toMatch(/http_request_duration_seconds_count\{method="GET",route="\/health",status_code="200"\} 1/);
    expect(res.body).toMatch(/route="unmatched",status_code="404"/);
    expect(res.body).toMatch(/museum_log_entries_total\{level="error",component="frontend:scene"\} 1/);
    expect(res.body).toMatch(/museum_anticheat_findings_total\{rule="jump-without-component",verdict="rejected"\} 1/);
    expect(res.body).toContain('process_cpu_seconds_total');

    // Through the reverse proxy, i.e. from the internet: hidden.
    const proxied = await app.inject({ method: 'GET', url: '/metrics', headers: { 'x-forwarded-for': '203.0.113.7' } });
    expect(proxied.statusCode).toBe(404);
    await app.close();
  });
});
