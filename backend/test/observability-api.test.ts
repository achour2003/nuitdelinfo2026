import type { FastifyInstance } from 'fastify';
import { get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type { Issue, IssueDetail, LogEntry, LogStats } from '../../shared/types';
import { buildApp, type AppConfig } from '../src/app';
import { Database } from '../src/db/database';
import type { LogService } from '../src/logging/logService';

let app: FastifyInstance;
let service: LogService;

async function start(config: Partial<AppConfig> = {}) {
  const db = await Database.open(':memory:');
  ({ app, service } = await buildApp({
    db,
    config: { corsOrigins: ['http://localhost:5173'], enableDebugRoutes: true, ...config },
  }));
  return app;
}

afterEach(() => app?.close());

const crash = { level: 'error', component: 'frontend.scene', message: 'WebGL context lost' } as const;

describe('browser ingest', () => {
  it('accepts a batch with breadcrumbs, client time and session', async () => {
    await start();
    const res = await app.inject({
      method: 'POST',
      url: '/logs/batch',
      headers: { 'user-agent': 'jury-laptop' },
      payload: {
        sessionId: 'sess-jury01',
        entries: [
          { ...crash, clientTime: '2026-12-03T15:47:01Z', breadcrumbs: [{ at: 'x', type: 'click', message: 'Time jump' }] },
          { level: 'info', component: 'frontend', message: 'reload' },
        ],
      },
    });
    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ accepted: 2 });

    const [, first] = service.logs.trace('sess-jury01').reverse();
    expect(first.context).toMatchObject({ clientTime: '2026-12-03T15:47:01Z', userAgent: 'jury-laptop', breadcrumbs: [{ type: 'click' }] });
  });

  it('accepts sendBeacon text/plain bodies and rejects broken JSON', async () => {
    await start();
    const body = JSON.stringify({ sessionId: 'sess-beacon', entries: [crash] });
    const ok = await app.inject({ method: 'POST', url: '/logs/batch', headers: { 'content-type': 'text/plain' }, payload: body });
    expect(ok.statusCode).toBe(202);
    const bad = await app.inject({ method: 'POST', url: '/logs/batch', headers: { 'content-type': 'text/plain' }, payload: '{nope' });
    expect(bad.statusCode).toBe(400);
  });

  it('takes the session from the header on single entries', async () => {
    await start();
    await app.inject({ method: 'POST', url: '/logs', headers: { 'x-session-id': 'sess-header1' }, payload: crash });
    expect(service.logs.trace('sess-header1')).toHaveLength(1);
  });

  it('throttles a flooding client and warns once', async () => {
    await start({ clientLogsPerMinute: 3 });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await app.inject({ method: 'POST', url: '/logs', payload: crash })).statusCode);
    expect(codes).toEqual([201, 201, 201, 429, 429]);
    expect(service.logs.query({ q: 'flood' })).toHaveLength(1);
  });
});

describe('correlation', () => {
  it('reuses a valid incoming request id and joins backend errors to the session', async () => {
    await start();
    const res = await app.inject({
      method: 'GET',
      url: '/debug/error?kind=db',
      headers: { 'x-request-id': 'req-fromfront', 'x-session-id': 'sess-joined' },
    });
    expect(res.headers['x-request-id']).toBe('req-fromfront');
    const [entry] = service.logs.trace('sess-joined');
    expect(entry).toMatchObject({ component: 'backend.db', requestId: 'req-fromfront' });
  });

  it('ignores a malformed request id', async () => {
    await start();
    const res = await app.inject({ method: 'GET', url: '/health', headers: { 'x-request-id': 'bad id!' } });
    expect(res.headers['x-request-id']).toMatch(/^req-[0-9a-f]{8}$/);
  });

  it('logs slow requests as warnings', async () => {
    await start({ slowRequestMs: 1 });
    app.get('/test/slow', async () => new Promise((resolve) => setTimeout(() => resolve('done'), 20)));
    await app.inject({ method: 'GET', url: '/test/slow' });
    const [slow] = service.logs.query({ q: 'Slow request' });
    expect(slow.context).toMatchObject({ route: '/test/slow', thresholdMs: 1 });
  });

  it('logs non-500 errors as warnings', async () => {
    await start();
    app.get('/test/teapot', async () => {
      throw Object.assign(new Error('I am a teapot'), { statusCode: 418 });
    });
    const res = await app.inject({ method: 'GET', url: '/test/teapot' });
    expect(res.statusCode).toBe(418);
    expect(service.logs.query({ level: 'warn', q: 'teapot' })).toHaveLength(1);
  });
});

describe('admin API', () => {
  async function seeded() {
    await start();
    for (const session of ['sess-aaaaaa', 'sess-bbbbbb']) {
      await app.inject({ method: 'POST', url: '/logs/batch', payload: { sessionId: session, entries: [crash] } });
    }
    await app.inject({ method: 'GET', url: '/debug/error?kind=db' });
    return service.issues.list().find((i) => i.component === 'frontend.scene') as Issue;
  }

  it('lists issues with diagnosis, filters them, and shows details', async () => {
    const issue = await seeded();
    expect(issue).toMatchObject({ count: 2, sessions: 2, diagnosis: { owner: 'Amine' } });

    const list: Issue[] = (await app.inject({ method: 'GET', url: '/issues?component=backend.db&hours=1' })).json();
    expect(list).toHaveLength(1);

    const detail: IssueDetail = (await app.inject({ method: 'GET', url: `/issues/${issue.fingerprint}` })).json();
    expect(detail.occurrences).toHaveLength(2);
    expect(detail.hourly).toHaveLength(24);
    expect((await app.inject({ method: 'GET', url: '/issues/0123456789ab' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/issues/not-a-fingerprint' })).statusCode).toBe(400);
  });

  it('resolves an issue, writes an audit entry, and exports a ticket', async () => {
    const issue = await seeded();
    const patched = await app.inject({
      method: 'PATCH',
      url: `/issues/${issue.fingerprint}`,
      payload: { status: 'resolved', note: 'Enabled 2.5D fallback' },
    });
    expect(patched.json()).toMatchObject({ status: 'resolved', note: 'Enabled 2.5D fallback' });
    expect(service.logs.query({ q: 'marked resolved' })).toHaveLength(1);
    expect((await app.inject({ method: 'GET', url: '/issues?status=resolved' })).json()).toHaveLength(1);
    expect((await app.inject({ method: 'PATCH', url: '/issues/0123456789ab', payload: { note: 'x' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PATCH', url: `/issues/${issue.fingerprint}`, payload: {} })).statusCode).toBe(400);

    const report = await app.inject({ method: 'GET', url: `/issues/${issue.fingerprint}/report` });
    expect(report.headers['content-type']).toContain('text/markdown');
    expect(report.body).toContain('Enabled 2.5D fallback');
    expect(report.body).toContain('/admin/#issue=');
    expect((await app.inject({ method: 'GET', url: '/issues/0123456789ab/report' })).statusCode).toBe(404);

    // Behind the proxy the console passes its public address, /api prefix included.
    const behindProxy = encodeURIComponent('https://museum.example.org/api/admin/');
    const proxied = await app.inject({ method: 'GET', url: `/issues/${issue.fingerprint}/report?consoleUrl=${behindProxy}` });
    expect(proxied.body).toContain('(https://museum.example.org/api/admin/#issue=');
    for (const bad of ['javascript:alert(1)//admin/', 'https://evil.example/phish', 'not a url']) {
      const res = await app.inject({ method: 'GET', url: `/issues/${issue.fingerprint}/report?consoleUrl=${encodeURIComponent(bad)}` });
      expect(res.body).not.toContain(bad);
    }
  });

  it('serves stats and session traces', async () => {
    await seeded();
    const stats: LogStats = (await app.inject({ method: 'GET', url: '/logs/stats?hours=6' })).json();
    expect(stats.bucketMinutes).toBe(5);
    expect(stats.openIssues).toBe(2);
    expect(stats.buckets.reduce((sum, b) => sum + b.error, 0)).toBe(3);

    const trace: LogEntry[] = (await app.inject({ method: 'GET', url: '/logs/trace/sess-aaaaaa' })).json();
    expect(trace).toHaveLength(1);
    const filtered: LogEntry[] = (await app.inject({ method: 'GET', url: '/logs?sessionId=sess-bbbbbb&q=WebGL' })).json();
    expect(filtered).toHaveLength(1);
  });

  it('protects every admin route with the token, header or query', async () => {
    await start({ adminToken: 'brass-key' });
    for (const url of ['/logs', '/logs/stats', '/logs/trace/sess-aaaaaa', '/issues', '/logs/stream']) {
      expect((await app.inject({ method: 'GET', url })).statusCode, url).toBe(401);
    }
    expect((await app.inject({ method: 'GET', url: '/issues', headers: { 'x-admin-token': 'wrong-key' } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/issues', headers: { 'x-admin-token': 'brass-key' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/logs/stats?token=brass-key' })).statusCode).toBe(200);
    // Ingest stays open: browsers have no token.
    expect((await app.inject({ method: 'POST', url: '/logs', payload: crash })).statusCode).toBe(201);
  });
});

describe('live stream', () => {
  it('pushes new entries to connected consoles over SSE', async () => {
    await start();
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as AddressInfo;
    const before = service.subscriberCount; // metrics also listen to the pipeline

    const received = await new Promise<string>((resolve, reject) => {
      const request = get(`http://127.0.0.1:${port}/logs/stream`, (res) => {
        expect(res.headers['content-type']).toContain('text/event-stream');
        let buffer = '';
        res.on('data', (chunk) => {
          buffer += chunk;
          if (buffer.includes('event: hello')) {
            if (service.subscriberCount === before + 1 && !buffer.includes('event: entry')) {
              service.record({ level: 'error', component: 'backend.ai', message: 'live one' });
            }
          }
          if (buffer.includes('event: entry')) {
            request.destroy();
            resolve(buffer);
          }
        });
      });
      request.on('error', reject);
    });
    expect(received).toContain('"message":"live one"');
    expect(received).toContain('"isNew":true');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(service.subscriberCount).toBe(before);
  });

  it('ends open streams on shutdown', async () => {
    await start();
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as AddressInfo;
    const ended = new Promise<void>((resolve) => {
      get(`http://127.0.0.1:${port}/logs/stream`, (res) => {
        res.once('data', () => void app.close());
        res.on('end', resolve);
        res.resume();
      });
    });
    await ended;
  });
});
