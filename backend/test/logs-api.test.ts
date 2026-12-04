import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import type { LogEntry } from '../../shared/types';
import { buildApp, type AppConfig } from '../src/app';
import { Database } from '../src/db/database';

let app: FastifyInstance;
let db: Database;

async function start(config: Partial<AppConfig> = {}) {
  db = await Database.open(':memory:');
  ({ app } = await buildApp({ db, config: { corsOrigins: ['http://localhost:5173'], ...config } }));
  return app;
}

async function logs(query = ''): Promise<LogEntry[]> {
  return (await app.inject({ method: 'GET', url: `/logs${query}` })).json();
}

afterEach(() => app?.close());

describe('POST /logs and GET /logs', () => {
  it('stores a frontend error with the user agent and returns it', async () => {
    await start();
    const res = await app.inject({
      method: 'POST',
      url: '/logs',
      headers: { 'user-agent': 'jury-browser', 'x-session-id': 'sess-123456' },
      payload: { level: 'error', component: 'frontend.scene', message: 'glTF failed', context: { era: '2016' } },
    });
    expect(res.statusCode).toBe(201);

    const [entry] = await logs('?component=frontend.scene&level=error&days=1');
    expect(entry).toMatchObject({
      component: 'frontend.scene',
      message: 'glTF failed',
      sessionId: 'sess-123456',
      context: { era: '2016', userAgent: 'jury-browser' },
    });
  });

  it("accepts the frontend logger's own format: any frontend zone, and its timestamp", async () => {
    await start();
    // Exactly what frontend/src/lib/logger.ts sends.
    const payload = { timestamp: '2026-12-04T09:59:58.000Z', level: 'error', component: 'frontend.3d', message: 'Babylon engine failed', context: { era: 'e2016' } };
    expect((await app.inject({ method: 'POST', url: '/logs', payload })).statusCode).toBe(201);

    const [entry] = await logs('?component=frontend.3d');
    expect(entry).toMatchObject({ component: 'frontend.3d', context: { clientTime: '2026-12-04T09:59:58.000Z', era: 'e2016' } });

    for (const component of ['frontend.', 'frontendx', 'frontend.UPPER', 'backend.db']) {
      expect((await app.inject({ method: 'POST', url: '/logs', payload: { ...payload, component } })).statusCode).toBe(400);
    }
    expect((await app.inject({ method: 'GET', url: '/logs?component=backend.http' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/logs?component=nope' })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/logs?level=fatal' })).statusCode).toBe(400);
  });

  it('takes a batch, also as text/plain from navigator.sendBeacon, and traces the session', async () => {
    await start();
    const batch = {
      sessionId: 'sess-beacon1',
      entries: [
        { level: 'info', component: 'frontend', message: 'opened the museum', breadcrumbs: [{ at: 't', kind: 'click', label: 'Start' }] },
        { level: 'error', component: 'frontend.runtime', message: 'x is undefined' },
      ],
    };
    const res = await app.inject({ method: 'POST', url: '/logs/batch', headers: { 'content-type': 'text/plain' }, payload: JSON.stringify(batch) });
    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ accepted: 2 });

    const trace: LogEntry[] = (await app.inject({ method: 'GET', url: '/logs/trace/sess-beacon1' })).json();
    expect(trace.map((e) => e.message)).toEqual(['opened the museum', 'x is undefined']);
    expect(trace[0].context).toMatchObject({ breadcrumbs: [{ kind: 'click' }] });

    const broken = await app.inject({ method: 'POST', url: '/logs/batch', headers: { 'content-type': 'text/plain' }, payload: '{nope' });
    expect(broken.statusCode).toBe(400);
  });

  it('throttles a browser stuck in an error loop, and says so once', async () => {
    await start({ clientLogsPerMinute: 2 });
    const payload = { level: 'error', component: 'frontend', message: 'loop' };
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await app.inject({ method: 'POST', url: '/logs', payload })).statusCode);
    expect(codes).toEqual([201, 201, 429, 429]);
    expect(await logs('?q=flood')).toHaveLength(1);
  });

  it('requires the admin token when one is configured, and stays shut in production without one', async () => {
    await start({ adminToken: 'secret' });
    expect((await app.inject({ method: 'GET', url: '/logs' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/logs', headers: { 'x-admin-token': 'secret' } })).statusCode).toBe(200);
    await app.close();

    await start({ production: true });
    expect((await app.inject({ method: 'GET', url: '/logs' })).statusCode).toBe(503);
    // The browser can still report its errors.
    const report = { level: 'error', component: 'frontend', message: 'still reported' };
    expect((await app.inject({ method: 'POST', url: '/logs', payload: report })).statusCode).toBe(201);
  });
});

describe('errors are logged at the HTTP boundary', () => {
  it('logs a handler crash under backend.http and hides details from the client', async () => {
    await start();
    app.get('/boom', async () => {
      throw new Error('Simulated handler crash');
    });
    const res = await app.inject({ method: 'GET', url: '/boom', headers: { 'x-session-id': 'sess-crash1' } });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'Internal server error', requestId: res.headers['x-request-id'] });

    const [entry] = await logs('?component=backend.http&level=error');
    expect(entry).toMatchObject({
      message: 'Simulated handler crash',
      requestId: res.json().requestId,
      sessionId: 'sess-crash1',
      context: { url: '/boom', status: 500, error: { name: 'Error' } },
    });
  });

  it('logs a failed query under backend.db with the SQL', async () => {
    await start();
    app.get('/bad-sql', async () => db.all('SELECT * FROM table_that_does_not_exist'));
    expect((await app.inject({ method: 'GET', url: '/bad-sql' })).statusCode).toBe(500);
    const [entry] = await logs('?component=backend.db');
    expect(entry.message).toContain('no such table');
    expect(entry.context).toMatchObject({ sql: 'SELECT * FROM table_that_does_not_exist' });
  });

  it('logs rejected and refused requests as warnings', async () => {
    await start();
    app.get('/teapot', async () => {
      throw Object.assign(new Error('I am a teapot'), { statusCode: 418 });
    });
    await app.inject({ method: 'POST', url: '/logs', payload: { nope: true } });
    expect((await app.inject({ method: 'GET', url: '/teapot' })).json()).toMatchObject({ error: 'I am a teapot' });

    const warnings = await logs('?level=warn');
    expect(warnings.map((e) => e.context?.url)).toEqual(['/teapot', '/logs']);
    expect(warnings[0].context).toMatchObject({ status: 418 });
  });

  it('logs slow requests', async () => {
    await start({ slowRequestMs: 1 });
    app.get('/slow', async () => new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 20)));
    await app.inject({ method: 'GET', url: '/slow' });
    const [entry] = await logs('?q=Slow');
    expect(entry).toMatchObject({ level: 'warn', context: { route: '/slow', thresholdMs: 1 } });
  });

  it('counts stored entries for Prometheus', async () => {
    await start();
    await app.inject({ method: 'POST', url: '/logs', payload: { level: 'error', component: 'frontend.scene', message: 'glTF failed' } });
    const res = await app.inject({ method: 'GET', url: '/metrics' });
    expect(res.body).toMatch(/museum_log_entries_total\{level="error",component="frontend:scene"\} 1/);
  });
});
