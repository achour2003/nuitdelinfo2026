import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ERA_IDS, ERA_RULES, REQUIRED_DISCOVERIES } from '../../shared/catalog';
import { buildApp } from '../src/app';
import { Database } from '../src/db/database';
import { loadConfig } from '../src/config';

let app: FastifyInstance;

beforeEach(async () => {
  ({ app } = await buildApp({
    db: await Database.open(':memory:'),
    config: { corsOrigins: ['http://localhost:5173'] },
    now: () => new Date('2026-12-04T10:00:00.000Z'),
  }));
});
afterEach(() => app.close());

describe('health', () => {
  it('answers ok with the server time and a request id', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', time: '2026-12-04T10:00:00.000Z' });
    expect(res.headers['x-request-id']).toMatch(/^req-/);
  });

  it('reuses a well-formed request id from the browser, and ignores a malformed one', async () => {
    const kept = await app.inject({ method: 'GET', url: '/health', headers: { 'x-request-id': 'front-1234' } });
    expect(kept.headers['x-request-id']).toBe('front-1234');
    const replaced = await app.inject({ method: 'GET', url: '/health', headers: { 'x-request-id': 'bad id!' } });
    expect(replaced.headers['x-request-id']).toMatch(/^req-/);
  });
});

describe('CORS', () => {
  it('lets the frontend origin call the API with our headers', async () => {
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/health',
      headers: {
        origin: 'http://localhost:5173',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type,x-session-id,x-player-id',
      },
    });
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-headers']).toContain('x-player-id');
  });

  it('does not allow other origins', async () => {
    const res = await app.inject({ method: 'GET', url: '/health', headers: { origin: 'https://evil.example' } });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('config', () => {
  it('has local defaults: port 3000 and the Vite dev server as origin', () => {
    expect(loadConfig({})).toMatchObject({ port: 3000, host: '0.0.0.0', corsOrigins: ['http://localhost:5173'] });
  });

  it('reads the environment and ignores a bad port', () => {
    const config = loadConfig({ PORT: 'abc', HOST: '127.0.0.1', CORS_ORIGIN: 'https://a.test, https://b.test,' });
    expect(config).toMatchObject({ port: 3000, host: '127.0.0.1', corsOrigins: ['https://a.test', 'https://b.test'] });
    expect(loadConfig({ PORT: '8080' }).port).toBe(8080);
  });
});

describe('shared game catalog', () => {
  it('describes the four eras the frontend plays, each with one repair component', () => {
    expect(ERA_IDS).toEqual(['e2006', 'e2016', 'e2026', 'e2036']);
    expect(ERA_RULES).toHaveLength(ERA_IDS.length);
    for (const rules of ERA_RULES) {
      expect(rules.exhibits.length).toBeGreaterThanOrEqual(REQUIRED_DISCOVERIES);
      expect(rules.component.id).toBeTruthy();
    }
  });
});
