import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Registry } from 'prom-client';
import { PLAYER_HEADER, REQUEST_HEADER, SESSION_HEADER } from '../../shared/types';
import type { Config } from './config';
import { generateRequestId } from './http/correlation';
import { registerMetrics, stdoutLogger } from './http/ops';

export type AppConfig = Pick<Config, 'corsOrigins'> & Partial<Pick<Config, 'logLevel'>>;

export interface AppDeps {
  config: AppConfig;
  /** JSON logs on stdout (pino), for Loki. Off in tests. */
  httpLog?: boolean;
  now?: () => Date;
}

export interface App {
  app: FastifyInstance;
  metrics: Registry;
}

export async function buildApp({ config, httpLog = false, now = () => new Date() }: AppDeps): Promise<App> {
  const app = Fastify({
    logger: httpLog ? stdoutLogger(config.logLevel) : false,
    genReqId: generateRequestId,
    trustProxy: true,
  });
  const metrics = registerMetrics(app);

  await app.register(cors, {
    origin: config.corsOrigins,
    exposedHeaders: [REQUEST_HEADER],
    allowedHeaders: ['content-type', SESSION_HEADER, REQUEST_HEADER, PLAYER_HEADER, 'x-admin-token'],
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
  });

  // Every response says which request it was, so a user's error can be matched to the log.
  app.addHook('onSend', async (request, reply) => {
    reply.header(REQUEST_HEADER, request.id);
  });

  app.get('/health', async () => ({ status: 'ok', time: now().toISOString() }));

  return { app, metrics };
}
