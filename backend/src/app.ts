import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { PLAYER_HEADER, REQUEST_HEADER, SESSION_HEADER } from '../../shared/types';
import type { Config } from './config';
import { copilote, type CopiloteOptions } from './copilote';
import { generateRequestId } from './http/correlation';

export type AppConfig = Pick<Config, 'corsOrigins'>;

export interface AppDeps {
  config: AppConfig;
  now?: () => Date;
  /** The companion's engine and logger; by default chosen from the environment. */
  copilote?: CopiloteOptions;
}

export interface App {
  app: FastifyInstance;
}

export async function buildApp({ config, now = () => new Date(), copilote: copiloteOptions = {} }: AppDeps): Promise<App> {
  const app = Fastify({ logger: false, genReqId: generateRequestId, trustProxy: true });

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

  await app.register(copilote, copiloteOptions);

  return { app };
}
