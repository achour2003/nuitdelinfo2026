import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';
import { Database, DbError } from '../src/db/database';
import { MIGRATIONS } from '../src/db/schema';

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

  it('migrates an old database forward and is idempotent', async () => {
    const db = await Database.open(':memory:');
    const current = MIGRATIONS.length;
    expect(db.version).toBe(current);
    const done = MIGRATIONS.map(() => 'SELECT 1');
    expect(db.migrate(done)).toBe(0);
    expect(db.migrate([...done, 'CREATE TABLE extra (x)'])).toBe(1);
    expect(db.version).toBe(current + 1);
  });

  it('rolls back a failed migration', async () => {
    const db = await Database.open(':memory:');
    expect(() => db.migrate([...MIGRATIONS.map(() => ''), 'CREATE TABLE half (x); NOT SQL'])).toThrow(DbError);
    expect(db.version).toBe(MIGRATIONS.length);
    expect(db.get("SELECT name FROM sqlite_master WHERE name = 'half'")).toBeUndefined();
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
      slowRequestMs: 1500,
      clientLogsPerMinute: 120,
      retentionDays: 30,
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
