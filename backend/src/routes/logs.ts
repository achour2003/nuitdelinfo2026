import type { FastifyInstance } from 'fastify';
import {
  LOG_COMPONENTS,
  LOG_LEVELS,
  type LogQuery,
  type NewLogEntry,
} from '../../../shared/types';
import type { LogStore } from '../logging/logStore';

/** The browser may only report frontend errors: it cannot forge backend.* entries. */
const CLIENT_COMPONENTS = LOG_COMPONENTS.filter((c) => c.startsWith('frontend'));

const postSchema = {
  body: {
    type: 'object',
    required: ['level', 'component', 'message'],
    additionalProperties: false,
    properties: {
      level: { type: 'string', enum: [...LOG_LEVELS] },
      component: { type: 'string', enum: CLIENT_COMPONENTS },
      message: { type: 'string', minLength: 1, maxLength: 2000 },
      context: { type: 'object' },
    },
  },
} as const;

const getSchema = {
  querystring: {
    type: 'object',
    additionalProperties: false,
    properties: {
      since: { type: 'string', format: 'date-time' },
      days: { type: 'number', minimum: 0, maximum: 90 },
      component: { type: 'string', enum: [...LOG_COMPONENTS] },
      level: { type: 'string', enum: [...LOG_LEVELS] },
      limit: { type: 'integer', minimum: 1, maximum: 1000 },
    },
  },
} as const;

export interface LogRoutesOptions {
  store: LogStore;
  /** When set, GET /logs needs header `x-admin-token: <token>`. */
  adminToken?: string;
}

export async function logRoutes(app: FastifyInstance, { store, adminToken }: LogRoutesOptions) {
  app.post<{ Body: NewLogEntry }>(
    '/logs',
    { schema: postSchema, bodyLimit: 32 * 1024 },
    async (request, reply) => {
      const entry = store.insert({
        ...request.body,
        context: {
          ...request.body.context,
          userAgent: request.headers['user-agent'],
        },
      });
      return reply.status(201).send({ id: entry.id });
    },
  );

  app.get<{ Querystring: LogQuery }>('/logs', { schema: getSchema }, async (request, reply) => {
    if (adminToken && request.headers['x-admin-token'] !== adminToken) {
      return reply.status(401).send({ error: 'Admin token required' });
    }
    return store.query(request.query);
  });
}
