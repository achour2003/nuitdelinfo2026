export interface Config {
  port: number;
  host: string;
  corsOrigins: string[];
  /** NODE_ENV=production: the admin API refuses to run without ADMIN_TOKEN. */
  production: boolean;
  /** When set, admin data (logs, incidents, stats) requires this token. */
  adminToken?: string;
  /** Second port that only serves GET /metrics (k3s scrapes 9464). Unset: /metrics on PORT only. */
  metricsPort?: number;
  /** pino level of the JSON lines on stdout. */
  logLevel: string;
}

const LOG_LEVELS = new Set(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** Reads settings from environment variables, with defaults that work for local dev. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const metricsPort = positiveInt(env.METRICS_PORT, 0);
  const logLevel = env.LOG_LEVEL?.toLowerCase() ?? '';
  return {
    port: positiveInt(env.PORT, 3000),
    host: env.HOST ?? '0.0.0.0',
    corsOrigins: (env.CORS_ORIGIN ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    production: env.NODE_ENV === 'production',
    adminToken: env.ADMIN_TOKEN || undefined,
    metricsPort: metricsPort || undefined,
    logLevel: LOG_LEVELS.has(logLevel) ? logLevel : 'info',
  };
}
