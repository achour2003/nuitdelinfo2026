import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';
import { Database, DbError } from '../src/db/database';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('Database', () => {
  it('persists to a file and reopens it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'museum-db-'));
    dirs.push(dir);
    const path = join(dir, 'nested', 'test.sqlite');

    const first = await Database.open(path);
    first.run("INSERT INTO logs (timestamp, level, component, message) VALUES ('t', 'info', 'frontend', 'kept')");
    first.close();

    const second = await Database.open(path);
    expect(second.get('SELECT message FROM logs')).toEqual({ message: 'kept' });
    second.close();
  });

  it('wraps SQL failures in DbError with the statement', async () => {
    const db = await Database.open(':memory:');
    let caught: unknown;
    try {
      db.all('SELECT nope FROM missing');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(DbError);
    expect((caught as DbError).sql).toBe('SELECT nope FROM missing');
  });
});

describe('loadConfig', () => {
  it('has working defaults', () => {
    expect(loadConfig({})).toEqual({
      port: 3001,
      host: '0.0.0.0',
      dbPath: './data/museum.sqlite',
      corsOrigins: ['http://localhost:5173'],
      enableDebugRoutes: false,
      adminToken: undefined,
    });
  });

  it('reads the environment', () => {
    const config = loadConfig({
      PORT: '8080',
      CORS_ORIGIN: 'https://a.example, https://b.example',
      ENABLE_DEBUG_ROUTES: 'true',
      ADMIN_TOKEN: 'tok',
    });
    expect(config).toMatchObject({
      port: 8080,
      corsOrigins: ['https://a.example', 'https://b.example'],
      enableDebugRoutes: true,
      adminToken: 'tok',
    });
  });

  it('ignores an invalid port', () => {
    expect(loadConfig({ PORT: 'abc' }).port).toBe(3001);
  });
});
