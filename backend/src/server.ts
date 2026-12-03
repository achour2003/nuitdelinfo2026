import { existsSync } from 'node:fs';
import { buildApp } from './app';
import { loadConfig } from './config';
import { Database } from './db/database';
import { describeError } from './logging/logger';

if (existsSync('.env')) process.loadEnvFile('.env');

const config = loadConfig();
const db = await Database.open(config.dbPath);
const { app, logger } = await buildApp({ db, config, httpLog: true });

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
    await app.close();
    db.close();
    process.exit(0);
  });
}

await app.listen({ port: config.port, host: config.host });
logger.info('backend.http', 'Server started', { port: config.port });
