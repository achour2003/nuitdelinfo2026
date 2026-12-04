import { existsSync } from 'node:fs';
import { buildApp } from './app';
import { loadConfig } from './config';
import { Database } from './db/database';
import { serveMetrics } from './http/ops';
import { describeError } from './logging/logger';

if (existsSync('.env')) process.loadEnvFile('.env');

const config = loadConfig();
const db = await Database.open(config.dbPath);
const { app, metrics, logger, service } = await buildApp({ db, config, httpLog: true });
const metricsServer = config.metricsPort ? await serveMetrics(metrics, config.metricsPort, config.host) : undefined;

// Crashes outside a request still reach the log store.
process.on('unhandledRejection', (reason) => {
  logger.error('backend.http', 'Unhandled promise rejection', { error: describeError(reason) });
});
process.on('uncaughtException', (error) => {
  logger.error('backend.http', `Uncaught exception: ${error.message}`, { error: describeError(error) });
  db.flush();
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    metricsServer?.close();
    await app.close();
    db.close();
    process.exit(0);
  });
}

if (config.production && !config.adminToken) {
  logger.warn('backend.http', 'ADMIN_TOKEN is not set: the admin API is disabled');
}

function prune() {
  const removed = service.logs.prune(config.retentionDays, service.now());
  if (removed > 0) logger.info('backend.db', `Pruned ${removed} log entries older than ${config.retentionDays} days`);
}
prune();
setInterval(prune, 6 * 60 * 60 * 1000).unref();

await app.listen({ port: config.port, host: config.host });
logger.info('backend.http', 'Server started', { port: config.port, metricsPort: config.metricsPort ?? config.port });
