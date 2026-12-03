export interface Config {
  port: number;
  host: string;
  dbPath: string;
  corsOrigins: string[];
  enableDebugRoutes: boolean;
  /** When set, admin data (logs, issues, stats) requires this token. */
  adminToken?: string;
  /** Requests slower than this are logged as warnings. */
  slowRequestMs: number;
  /** Log entries one browser IP may send per minute. */
  clientLogsPerMinute: number;
  /** Logs older than this are deleted. */
  retentionDays: number;
}

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** Reads settings from environment variables, with defaults that work for local dev. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: positiveInt(env.PORT, 3001),
    host: env.HOST ?? '0.0.0.0',
    dbPath: env.DB_PATH ?? './data/museum.sqlite',
    corsOrigins: (env.CORS_ORIGIN ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    enableDebugRoutes: env.ENABLE_DEBUG_ROUTES === 'true',
    adminToken: env.ADMIN_TOKEN || undefined,
    slowRequestMs: positiveInt(env.SLOW_REQUEST_MS, 1500),
    clientLogsPerMinute: positiveInt(env.CLIENT_LOGS_PER_MINUTE, 120),
    retentionDays: positiveInt(env.LOG_RETENTION_DAYS, 30),
  };
}
