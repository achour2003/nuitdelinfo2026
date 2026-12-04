import Fastify from 'fastify';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { Database } from '../src/db/database';
import { adminGuard, type AdminAccess } from '../src/http/correlation';
import { mirrorToStdout, serveMetrics, stdoutComponent, stdoutLogger } from '../src/http/ops';
import { LogService } from '../src/logging/logService';

describe('stdout logs for Loki (docs/devops.md §5)', () => {
  it('names components the way the dashboards group them', () => {
    expect(stdoutComponent('backend.ai')).toBe('ai');
    expect(stdoutComponent('backend.anticheat')).toBe('anticheat');
    expect(stdoutComponent('frontend.scene')).toBe('frontend:scene');
    expect(stdoutComponent('frontend')).toBe('frontend');
  });

  it('writes one JSON line per event, with a text level and an ISO time', async () => {
    const lines: Record<string, unknown>[] = [];
    const stream = new Writable({
      write(chunk, _encoding, done) {
        lines.push(JSON.parse(String(chunk)));
        done();
      },
    });
    const app = Fastify({ logger: { ...(stdoutLogger('info') as object), stream } });
    app.log.error({ component: 'db' }, 'Query failed');
    app.log.debug('below the level: dropped');

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ level: 'error', component: 'db', msg: 'Query failed' });
    expect(String(lines[0].time)).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    await app.close();
  });

  it('never prints the admin token of a request url', async () => {
    const lines: Record<string, unknown>[] = [];
    const stream = new Writable({
      write(chunk, _encoding, done) {
        lines.push(JSON.parse(String(chunk)));
        done();
      },
    });
    const app = Fastify({ logger: { ...(stdoutLogger('info') as object), stream } });
    app.get('/logs/stats', async () => ({}));
    await app.inject({ method: 'GET', url: '/logs/stats?token=s3cret' });

    const incoming = lines.find((line) => line.msg === 'incoming request');
    expect(incoming).toMatchObject({ req: { method: 'GET', url: '/logs/stats?token=[redacted]' } });
    expect(JSON.stringify(lines)).not.toContain('s3cret');
    await app.close();
  });

  it('mirrors every stored entry, frontend errors included, as one line', async () => {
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
    service.record({ level: 'warn', component: 'backend.db', message: 'Slow query', requestId: 'req-1' });

    expect(lines[0]).toMatchObject({ level: 'error', component: 'frontend:3d', msg: 'Babylon engine failed', sessionId: 'sess-12345678', context: { era: 'e2016' } });
    expect(lines[1]).toMatchObject({ level: 'warn', component: 'db', reqId: 'req-1' });
    await app.close();
  });
});

describe('GET /metrics (Prometheus)', () => {
  it('exposes request latency by route and status, and default process metrics', async () => {
    const { app } = await buildApp({ db: await Database.open(':memory:'), config: { corsOrigins: [] } });
    await app.inject({ method: 'GET', url: '/health' });
    await app.inject({ method: 'GET', url: '/no-such-page' });

    const res = await app.inject({ method: 'GET', url: '/metrics' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.body).toMatch(/http_request_duration_seconds_count\{method="GET",route="\/health",status_code="200"\} 1/);
    expect(res.body).toMatch(/route="unmatched",status_code="404"/);
    expect(res.body).not.toMatch(/route="\/metrics"/);
    expect(res.body).toContain('process_cpu_seconds_total');

    // Through the reverse proxy, i.e. from the internet: hidden.
    const proxied = await app.inject({ method: 'GET', url: '/metrics', headers: { 'x-forwarded-for': '203.0.113.7' } });
    expect(proxied.statusCode).toBe(404);
    await app.close();
  });

  it('can also serve them alone on METRICS_PORT, as k3s scrapes them', async () => {
    const { app, metrics } = await buildApp({ db: await Database.open(':memory:'), config: { corsOrigins: [] } });
    const server = await serveMetrics(metrics, 0, '127.0.0.1');
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const res = await fetch(`${base}/metrics`);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('http_request_duration_seconds');
      expect((await fetch(`${base}/health`)).status).toBe(404);
      expect((await fetch(`${base}/metrics`, { method: 'POST' })).status).toBe(404);
    } finally {
      server.close();
      await app.close();
    }
  });
});

describe('admin access (ADMIN_TOKEN)', () => {
  async function adminStatus(access: AdminAccess, headers: Record<string, string> = {}, url = '/admin-data') {
    const app = Fastify();
    app.get('/admin-data', { preHandler: adminGuard(access) }, async () => ({ ok: true }));
    const res = await app.inject({ method: 'GET', url, headers });
    await app.close();
    return res.statusCode;
  }

  it('is open in local dev when no token is set', async () => {
    expect(await adminStatus({})).toBe(200);
  });

  it('is disabled in production when no token is set', async () => {
    expect(await adminStatus({ production: true })).toBe(503);
  });

  it('requires the token from the header, or from ?token= for EventSource', async () => {
    const access = { adminToken: 'secret', production: true };
    expect(await adminStatus(access)).toBe(401);
    expect(await adminStatus(access, { 'x-admin-token': 'wrong' })).toBe(401);
    expect(await adminStatus(access, { 'x-admin-token': 'secret' })).toBe(200);
    expect(await adminStatus(access, {}, '/admin-data?token=secret')).toBe(200);
  });
});

describe('ops settings', () => {
  it('reads NODE_ENV, ADMIN_TOKEN, METRICS_PORT and LOG_LEVEL', () => {
    expect(loadConfig({ NODE_ENV: 'production', ADMIN_TOKEN: 's3cret', METRICS_PORT: '9464', LOG_LEVEL: 'WARN' })).toMatchObject({
      production: true,
      adminToken: 's3cret',
      metricsPort: 9464,
      logLevel: 'warn',
    });
  });

  it('defaults to dev, no token, metrics on PORT only and info logs', () => {
    expect(loadConfig({ ADMIN_TOKEN: '', METRICS_PORT: 'x', LOG_LEVEL: 'loud' })).toMatchObject({
      production: false,
      adminToken: undefined,
      metricsPort: undefined,
      logLevel: 'info',
    });
  });
});
