import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createRequire } from 'node:module';
import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import { MIGRATIONS } from './schema';

export type Params = SqlValue[];
export type Row = Record<string, SqlValue>;

/**
 * Thrown for any failed SQL statement. Carries the SQL so the error handler
 * can log it under the `backend.db` component (défi D).
 */
export class DbError extends Error {
  constructor(
    message: string,
    readonly sql: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'DbError';
  }
}

const SAVE_DELAY_MS = 200;

/**
 * Small wrapper around sql.js (SQLite compiled to WebAssembly: no native build step).
 * sql.js keeps the database in memory; when `path` is a file we write it back to disk
 * shortly after each change, and on `close()`.
 */
/**
 * The SQLite engine, loaded once. The WASM bytes are read from node_modules and handed over,
 * so sql.js never guesses where to fetch them (it would guess wrong in a bundle or under jsdom).
 */
let engine: ReturnType<typeof initSqlJs> | undefined;
function sqlEngine() {
  if (!engine) {
    const wasm = readFileSync(createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'));
    engine = initSqlJs({ wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer });
  }
  return engine;
}

export class Database {
  private saveTimer: NodeJS.Timeout | undefined;

  private constructor(
    private readonly db: SqlJsDatabase,
    private readonly path: string,
  ) {}

  static async open(path: string): Promise<Database> {
    const SQL = await sqlEngine();
    const inMemory = path === ':memory:';
    const data = !inMemory && existsSync(path) ? readFileSync(path) : undefined;
    const database = new Database(new SQL.Database(data), path);
    database.migrate(MIGRATIONS);
    return database;
  }

  /** Schema version, from `PRAGMA user_version`. */
  get version(): number {
    return Number(this.get('PRAGMA user_version')?.user_version ?? 0);
  }

  /** Applies the migrations not applied yet, each in its own transaction. */
  migrate(migrations: readonly string[]): number {
    const from = this.version;
    for (let index = from; index < migrations.length; index++) {
      const sql = migrations[index];
      this.transaction(() => {
        this.wrap(sql, () => this.db.exec(sql));
        this.db.exec(`PRAGMA user_version = ${index + 1}`);
      });
    }
    const applied = Math.max(migrations.length - from, 0);
    if (applied > 0) this.scheduleSave();
    return applied;
  }

  /** Runs `fn` atomically: all its statements are kept, or none. */
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  /** Runs a write statement and returns the new row id. */
  run(sql: string, params: Params = []): number {
    this.wrap(sql, () => this.db.run(sql, params));
    const id = this.get('SELECT last_insert_rowid() AS id')?.id;
    this.scheduleSave();
    return Number(id);
  }

  all(sql: string, params: Params = []): Row[] {
    return this.wrap(sql, () => {
      const statement = this.db.prepare(sql);
      try {
        statement.bind(params);
        const rows: Row[] = [];
        while (statement.step()) rows.push(statement.getAsObject());
        return rows;
      } finally {
        statement.free();
      }
    });
  }

  get(sql: string, params: Params = []): Row | undefined {
    return this.all(sql, params)[0];
  }

  /** Writes pending changes to disk now. */
  flush(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (this.path === ':memory:') return;
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, Buffer.from(this.db.export()));
  }

  close(): void {
    this.flush();
    this.db.close();
  }

  private scheduleSave(): void {
    if (this.path === ':memory:' || this.saveTimer) return;
    this.saveTimer = setTimeout(() => this.flush(), SAVE_DELAY_MS);
    this.saveTimer.unref();
  }

  private wrap<T>(sql: string, fn: () => T): T {
    try {
      return fn();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new DbError(`SQL failed: ${reason}`, sql, { cause: error });
    }
  }
}
