import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LogEntry } from '../../shared/types';
import { buildApp } from '../src/app';
import { Database } from '../src/db/database';

let app: FastifyInstance;
let db: Database;

async function start(config: { enableDebugRoutes?: boolean; adminToken?: string } = {}) {
  db = await Database.open(':memory:');
  ({ app } = await buildApp({
    db,
    config: { corsOrigins: ['http://localhost:5173'], enableDebugRoutes: true, ...config },
  }));
}

async function logs(query = ''): Promise<LogEntry[]> {
  return (await app.inject({ method: 'GET', url: `/logs${query}` })).json();
}

beforeEach(() => start());
afterEach(() => app.close());

describe('health', () => {
  it('answers ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.json()).toMatchObject({ status: 'ok' });
    expect(res.headers['x-request-id']).toMatch(/^req-/);
  });
});

describe('POST /logs and GET /logs', () => {
  it('stores a frontend error with the user agent and returns it', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/logs',
      headers: { 'user-agent': 'jury-browser' },
      payload: { level: 'error', component: 'frontend.scene', message: 'glTF failed', context: { era: '2016' } },
    });
    expect(res.statusCode).toBe(201);

    const [entry] = await logs('?component=frontend.scene&level=error&days=1');
    expect(entry).toMatchObject({
      component: 'frontend.scene',
      message: 'glTF failed',
      context: { era: '2016', userAgent: 'jury-browser' },
    });
  });

  it("accepts the frontend logger's own format: any frontend zone, and its timestamp", async () => {
    // Exactly what frontend/src/lib/logger.ts sends.
    const payload = { timestamp: '2026-12-04T09:59:58.000Z', level: 'error', component: 'frontend.3d', message: 'Babylon engine failed', context: { era: 'e2016' } };
    expect((await app.inject({ method: 'POST', url: '/logs', payload })).statusCode).toBe(201);

    const [entry] = await logs('?component=frontend.3d');
    expect(entry).toMatchObject({ component: 'frontend.3d', context: { clientTime: '2026-12-04T09:59:58.000Z', era: 'e2016' } });
    const stats = (await app.inject({ method: 'GET', url: '/logs/stats?hours=24' })).json();
    expect(stats.components.find((c: { component: string }) => c.component === 'frontend.3d')).toMatchObject({ status: 'degraded' });

    for (const component of ['frontend.', 'frontendx', 'frontend.UPPER', 'backend.db']) {
      expect((await app.inject({ method: 'POST', url: '/logs', payload: { ...payload, component } })).statusCode).toBe(400);
    }
    expect((await app.inject({ method: 'GET', url: '/logs?component=backend.anticheat' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/logs?component=nope' })).statusCode).toBe(400);
  });

  it('refuses backend components from the browser', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/logs',
      payload: { level: 'error', component: 'backend.db', message: 'forged' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects bad filters', async () => {
    const res = await app.inject({ method: 'GET', url: '/logs?level=fatal' });
    expect(res.statusCode).toBe(400);
  });

  it('requires the admin token when one is configured', async () => {
    await app.close();
    await start({ adminToken: 'secret' });
    expect((await app.inject({ method: 'GET', url: '/logs' })).statusCode).toBe(401);
    const ok = await app.inject({ method: 'GET', url: '/logs', headers: { 'x-admin-token': 'secret' } });
    expect(ok.statusCode).toBe(200);
  });
});

describe('errors are logged at every backend level', () => {
  it('logs a handler crash under backend.http and hides details from the client', async () => {
    const res = await app.inject({ method: 'GET', url: '/debug/error?kind=handler' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toMatchObject({ error: 'Internal server error' });

    const [entry] = await logs('?component=backend.http&level=error');
    expect(entry.message).toContain('Simulated handler crash');
    expect(entry).toMatchObject({ requestId: res.json().requestId, context: { url: '/debug/error?kind=handler', status: 500 } });
  });

  it('logs a failed query under backend.db with the SQL', async () => {
    await app.inject({ method: 'GET', url: '/debug/error?kind=db' });
    const [entry] = await logs('?component=backend.db');
    expect(entry.message).toContain('no such table');
    expect(entry.context).toMatchObject({ sql: 'SELECT * FROM table_that_does_not_exist' });
  });

  it('logs rejected requests as warnings', async () => {
    await app.inject({ method: 'POST', url: '/score', payload: { nope: true } });
    const [entry] = await logs('?level=warn');
    expect(entry).toMatchObject({ component: 'backend.http', context: { method: 'POST', url: '/score' } });
  });

  it('does not expose debug routes unless enabled', async () => {
    await app.close();
    await start({ enableDebugRoutes: false });
    expect((await app.inject({ method: 'GET', url: '/debug/error' })).statusCode).toBe(404);
  });
});
