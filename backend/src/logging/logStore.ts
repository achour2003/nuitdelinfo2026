import type { LogEntry, LogQuery, NewLogEntry } from '../../../shared/types';
import type { Database, Params } from '../db/database';

/** Context larger than this is cut, so one noisy client cannot bloat the database. */
export const MAX_CONTEXT_CHARS = 8000;
export const DEFAULT_LIMIT = 200;
export const MAX_LIMIT = 1000;

export class LogStore {
  constructor(
    private readonly db: Database,
    private readonly now: () => Date = () => new Date(),
  ) {}

  insert(entry: NewLogEntry): LogEntry {
    const timestamp = this.now().toISOString();
    const context = serializeContext(entry.context);
    const id = this.db.run(
      'INSERT INTO logs (timestamp, level, component, message, context) VALUES (?, ?, ?, ?, ?)',
      [timestamp, entry.level, entry.component, entry.message, context],
    );
    return { id, timestamp, ...entry };
  }

  /** Newest first. */
  query(query: LogQuery = {}): LogEntry[] {
    const where: string[] = [];
    const params: Params = [];

    const since = resolveSince(query, this.now());
    if (since) {
      where.push('timestamp >= ?');
      params.push(since);
    }
    if (query.component) {
      where.push('component = ?');
      params.push(query.component);
    }
    if (query.level) {
      where.push('level = ?');
      params.push(query.level);
    }

    const limit = Math.min(Math.max(query.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    params.push(limit);

    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = this.db.all(
      `SELECT id, timestamp, level, component, message, context FROM logs ${clause} ORDER BY id DESC LIMIT ?`,
      params,
    );
    return rows.map((row) => ({
      id: Number(row.id),
      timestamp: String(row.timestamp),
      level: row.level as LogEntry['level'],
      component: row.component as LogEntry['component'],
      message: String(row.message),
      ...(row.context ? { context: JSON.parse(String(row.context)) } : {}),
    }));
  }
}

function resolveSince(query: LogQuery, now: Date): string | undefined {
  if (query.since) return new Date(query.since).toISOString();
  if (query.days !== undefined) {
    return new Date(now.getTime() - query.days * 24 * 60 * 60 * 1000).toISOString();
  }
  return undefined;
}

function serializeContext(context: Record<string, unknown> | undefined): string | null {
  if (!context) return null;
  const json = JSON.stringify(context);
  if (json.length <= MAX_CONTEXT_CHARS) return json;
  return JSON.stringify({ truncated: true, preview: json.slice(0, MAX_CONTEXT_CHARS) });
}
