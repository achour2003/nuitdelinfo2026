import cors from '@fastify/cors';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { REQUEST_HEADER, SESSION_HEADER } from '../../shared/types';
import type { Config } from './config';
import { Database, DbError } from './db/database';
import { InvalidProgressError } from './game/progress';
import { ProgressRepository, ScoreRepository } from './game/repositories';
import { generateRequestId, sessionIdOf } from './http/correlation';
import { describeError, Logger } from './logging/logger';
import { LogService } from './logging/logService';
import { adminRoutes } from './routes/admin';
import { debugRoutes } from './routes/debug';
import { gameRoutes } from './routes/game';
import { issueRoutes } from './routes/issues';
import { logRoutes } from './routes/logs';

export type AppConfig = Pick<Config, 'corsOrigins' | 'enableDebugRoutes' | 'adminToken'> &
  Partial<Pick<Config, 'slowRequestMs' | 'clientLogsPerMinute'>>;

export interface AppDeps {
  db: Database;
  config: AppConfig;
  /** Fastify's own request logging (pino). Off in tests. */
  httpLog?: boolean;
  now?: () => Date;
}

export interface App {
  app: FastifyInstance;
  logger: Logger;
  service: LogService;
}

/** Routes whose duration is not a performance signal. */
const NOT_TIMED = new Set(['/logs/stream']);

export async function buildApp({ db, config, httpLog = false, now }: AppDeps): Promise<App> {
  const service = new LogService(db, now);
  const logger = new Logger(service);
  const app = Fastify({ logger: httpLog, genReqId: generateRequestId, trustProxy: true });
  const slowMs = config.slowRequestMs ?? 1500;

  await app.register(cors, {
    origin: config.corsOrigins,
    exposedHeaders: [REQUEST_HEADER],
    allowedHeaders: ['content-type', SESSION_HEADER, REQUEST_HEADER, 'x-admin-token'],
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
  });

  // Every response says which request it was, so a user's error can be matched to the log.
  app.addHook('onSend', async (request, reply) => {
    reply.header(REQUEST_HEADER, request.id);
  });

  app.addHook('onResponse', async (request, reply) => {
    const route = request.routeOptions.url;
    if (!route || NOT_TIMED.has(route) || reply.elapsedTime < slowMs) return;
    logger.with({ requestId: request.id, sessionId: sessionIdOf(request) }).warn('backend.http', 'Slow request', {
      method: request.method,
      route,
      ms: Math.round(reply.elapsedTime),
      thresholdMs: slowMs,
    });
  });

  // Every failed request ends up in the log store (défi D), tagged with the right component.
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const scoped = logger.with({ requestId: request.id, sessionId: sessionIdOf(request) });
    const base = { method: request.method, url: request.url, route: request.routeOptions.url };

    if (error.validation || error instanceof InvalidProgressError) {
      scoped.warn('backend.http', `Rejected request: ${error.message}`, base);
      return reply.status(400).send({ error: error.message, requestId: request.id });
    }

    const status = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    if (status < 500) {
      scoped.warn('backend.http', error.message, { ...base, status });
      return reply.status(status).send({ error: error.message, requestId: request.id });
    }

    const isDb = error instanceof DbError;
    scoped.error(isDb ? 'backend.db' : 'backend.http', error.message, {
      ...base,
      status,
      ...(isDb ? { sql: error.sql } : {}),
      error: describeError(error),
    });
    return reply.status(status).send({ error: 'Internal server error', requestId: request.id });
  });

  app.get('/health', async () => ({ status: 'ok', time: service.now().toISOString() }));

  await app.register(logRoutes, {
    service,
    logger,
    adminToken: config.adminToken,
    clientLogsPerMinute: config.clientLogsPerMinute,
  });
  await app.register(issueRoutes, { service, logger, adminToken: config.adminToken });
  await app.register(adminRoutes);
  await app.register(gameRoutes, {
    progress: new ProgressRepository(db),
    scores: new ScoreRepository(db),
    logger,
    now,
  });
  if (config.enableDebugRoutes) {
    await app.register(debugRoutes, { db });
  }

  return { app, logger, service };
}
