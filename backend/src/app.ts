import cors from '@fastify/cors';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { Config } from './config';
import { Database, DbError } from './db/database';
import { InvalidProgressError } from './game/progress';
import { ProgressRepository, ScoreRepository } from './game/repositories';
import { describeError, Logger } from './logging/logger';
import { LogStore } from './logging/logStore';
import { debugRoutes } from './routes/debug';
import { gameRoutes } from './routes/game';
import { logRoutes } from './routes/logs';

export interface AppDeps {
  db: Database;
  config: Pick<Config, 'corsOrigins' | 'enableDebugRoutes' | 'adminToken'>;
  /** Fastify's own request logging (pino). Off in tests. */
  httpLog?: boolean;
  now?: () => Date;
}

export interface App {
  app: FastifyInstance;
  logger: Logger;
}

export async function buildApp({ db, config, httpLog = false, now }: AppDeps): Promise<App> {
  const store = new LogStore(db, now);
  const logger = new Logger(store);
  const app = Fastify({ logger: httpLog });

  await app.register(cors, { origin: config.corsOrigins });

  // Every failed request ends up in the log store (défi D), tagged with the right component.
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const base = { method: request.method, url: request.url, requestId: request.id };

    if (error.validation || error instanceof InvalidProgressError) {
      logger.warn('backend.http', `Rejected request: ${error.message}`, base);
      return reply.status(400).send({ error: error.message, requestId: request.id });
    }

    const status = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    const isDb = error instanceof DbError;
    logger.error(isDb ? 'backend.db' : 'backend.http', error.message, {
      ...base,
      status,
      ...(isDb ? { sql: error.sql } : {}),
      error: describeError(error),
    });
    return reply.status(status).send({
      error: status >= 500 ? 'Internal server error' : error.message,
      requestId: request.id,
    });
  });

  app.get('/health', async () => ({ status: 'ok' }));

  await app.register(logRoutes, { store, adminToken: config.adminToken });
  await app.register(gameRoutes, {
    progress: new ProgressRepository(db),
    scores: new ScoreRepository(db),
    logger,
    now,
  });
  if (config.enableDebugRoutes) {
    await app.register(debugRoutes, { db });
  }

  return { app, logger };
}
