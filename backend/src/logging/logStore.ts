import {
  LOG_COMPONENTS,
  type ComponentHealth,
  type LogComponent,
  type LogEntry,
  type LogQuery,
  type NewLogEntry,
  type StatsBucket,
} from '../../../shared/types';
import type { Database, Params, Row } from '../db/database';

/** Context larger than this is cut, so one noisy client cannot bloat the database. */
export const MAX_CONTEXT_CHARS = 8000;
export const DEFAULT_LIMIT = 200;
export const MAX_LIMIT = 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const COLUMNS = 'id, timestamp, level, component, message, context, fingerprint, request_id, session_id';

export interface StoredEntry extends NewLogEntry {
  timestamp: string;
  fingerprint?: string;
}

/** Raw access to the `logs` table. Use LogService to record entries. */
export class LogStore {
  constructor(private readonly db: Database) {}

  insert(entry: StoredEntry): LogEntry {
    const row: Row = {
      timestamp: entry.timestamp,
      level: entry.level,
      component: entry.component,
      message: entry.message,
      context: serializeContext(entry.context),
      fingerprint: entry.fingerprint ?? null,
      request_id: entry.requestId ?? null,
      session_id: entry.sessionId ?? null,
    };
    row.id = this.db.run(
      `INSERT INTO logs (timestamp, level, component, message, context, fingerprint, request_id, session_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [row.timestamp, row.level, row.component, row.message, row.context, row.fingerprint, row.request_id, row.session_id],
    );
    return toEntry(row);
  }

  /** Newest first. */
  query(query: LogQuery = {}, now: Date = new Date()): LogEntry[] {
    const where: string[] = [];
    const params: Params = [];
    const add = (clause: string, value: string | number) => {
      where.push(clause);
      params.push(value);
    };

    const since = resolveSince(query, now);
    if (since) add('timestamp >= ?', since);
    if (query.until) add('timestamp < ?', new Date(query.until).toISOString());
    if (query.component) add('component = ?', query.component);
    if (query.level) add('level = ?', query.level);
    if (query.requestId) add('request_id = ?', query.requestId);
    if (query.sessionId) add('session_id = ?', query.sessionId);
    if (query.fingerprint) add('fingerprint = ?', query.fingerprint);
    if (query.q) add("message LIKE ? ESCAPE '\\'", `%${query.q.replace(/[\\%_]/g, '\\$&')}%`);

    const limit = Math.min(Math.max(query.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    params.push(limit);

    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return this.db
      .all(`SELECT ${COLUMNS} FROM logs ${clause} ORDER BY id DESC LIMIT ?`, params)
      .map(toEntry);
  }

  /** Everything one browser session did, oldest first: the story before the crash. */
  trace(sessionId: string, limit = 500): LogEntry[] {
    return this.db
      .all(`SELECT ${COLUMNS} FROM logs WHERE session_id = ? ORDER BY id ASC LIMIT ?`, [sessionId, limit])
      .map(toEntry);
  }

  latest(fingerprint: string): LogEntry | undefined {
    return this.query({ fingerprint, limit: 1 })[0];
  }

  /** Counts per time bucket and level, empty buckets included. */
  buckets(from: Date, to: Date, bucketMinutes: number): StatsBucket[] {
    const bucketMs = bucketMinutes * 60 * 1000;
    const count = Math.max(1, Math.ceil((to.getTime() - from.getTime()) / bucketMs));
    const buckets: StatsBucket[] = Array.from({ length: count }, (_, i) => ({
      start: new Date(from.getTime() + i * bucketMs).toISOString(),
      error: 0,
      warn: 0,
      info: 0,
    }));
    const rows = this.db.all(
      `SELECT CAST((julianday(timestamp) - julianday(?)) * 1440 / ? AS INTEGER) AS bucket, level, COUNT(*) AS n
       FROM logs WHERE timestamp >= ? AND timestamp < ? GROUP BY bucket, level`,
      [from.toISOString(), bucketMinutes, from.toISOString(), to.toISOString()],
    );
    for (const row of rows) {
      const bucket = buckets[Number(row.bucket)];
      const level = row.level as keyof Omit<StatsBucket, 'start'>;
      if (bucket && level in bucket) bucket[level] += Number(row.n);
    }
    return buckets;
  }

  health(now: Date): ComponentHealth[] {
    const hourAgo = new Date(now.getTime() - HOUR_MS).toISOString();
    const dayAgo = new Date(now.getTime() - DAY_MS).toISOString();
    const rows = this.db.all(
      `SELECT component,
              SUM(CASE WHEN timestamp >= ? THEN 1 ELSE 0 END) AS last_hour,
              SUM(CASE WHEN timestamp >= ? THEN 1 ELSE 0 END) AS last_day,
              MAX(timestamp) AS last_error
       FROM logs WHERE level = 'error' AND timestamp >= ? GROUP BY component`,
      [hourAgo, dayAgo, dayAgo],
    );
    const byComponent = new Map(rows.map((row) => [String(row.component), row]));
    // The known components always show; a frontend zone appears while it has errors in the last day.
    const components = [...new Set<LogComponent>([...LOG_COMPONENTS, ...(byComponent.keys() as Iterable<LogComponent>)])];
    return components.map((component) => {
      const row = byComponent.get(component);
      const errorsLastHour = Number(row?.last_hour ?? 0);
      const errorsLastDay = Number(row?.last_day ?? 0);
      return {
        component,
        status: errorsLastHour >= 10 ? 'down' : errorsLastHour > 0 ? 'degraded' : 'ok',
        errorsLastHour,
        errorsLastDay,
        ...(row?.last_error ? { lastErrorAt: String(row.last_error) } : {}),
      };
    });
  }

  /** Deletes entries older than `days`; returns how many. */
  prune(days: number, now: Date): number {
    const cutoff = new Date(now.getTime() - days * DAY_MS).toISOString();
    const before = Number(this.db.get('SELECT COUNT(*) AS n FROM logs')?.n);
    this.db.run('DELETE FROM logs WHERE timestamp < ?', [cutoff]);
    return before - Number(this.db.get('SELECT COUNT(*) AS n FROM logs')?.n);
  }
}

function toEntry(row: Row): LogEntry {
  return {
    id: Number(row.id),
    timestamp: String(row.timestamp),
    level: row.level as LogEntry['level'],
    component: row.component as LogEntry['component'],
    message: String(row.message),
    ...(row.context ? { context: JSON.parse(String(row.context)) } : {}),
    ...(row.fingerprint ? { fingerprint: String(row.fingerprint) } : {}),
    ...(row.request_id ? { requestId: String(row.request_id) } : {}),
    ...(row.session_id ? { sessionId: String(row.session_id) } : {}),
  };
}

function resolveSince(query: LogQuery, now: Date): string | undefined {
  if (query.since) return new Date(query.since).toISOString();
  if (query.days !== undefined) return new Date(now.getTime() - query.days * DAY_MS).toISOString();
  return undefined;
}

function serializeContext(context: Record<string, unknown> | undefined): string | null {
  if (!context || Object.keys(context).length === 0) return null;
  const json = JSON.stringify(context);
  if (json.length <= MAX_CONTEXT_CHARS) return json;
  return JSON.stringify({ truncated: true, preview: json.slice(0, MAX_CONTEXT_CHARS) });
}
