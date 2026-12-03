export interface Config {
  port: number;
  host: string;
  dbPath: string;
  corsOrigins: string[];
  enableDebugRoutes: boolean;
  /** When set, reading logs requires this token (header x-admin-token). */
  adminToken?: string;
}

/** Reads settings from environment variables, with defaults that work for local dev. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? 3001);
  return {
    port: Number.isInteger(port) && port > 0 ? port : 3001,
    host: env.HOST ?? '0.0.0.0',
    dbPath: env.DB_PATH ?? './data/museum.sqlite',
    corsOrigins: (env.CORS_ORIGIN ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    enableDebugRoutes: env.ENABLE_DEBUG_ROUTES === 'true',
    adminToken: env.ADMIN_TOKEN || undefined,
  };
}
