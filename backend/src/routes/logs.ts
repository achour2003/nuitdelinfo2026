import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ServerResponse } from 'node:http';
import {
  LOG_LEVELS,
  type ClientLogBatch,
  type LogQuery,
  type NewLogEntry,
} from '../../../shared/types';
import { adminGuard, clientKey, sessionIdOf, type AdminAccess } from '../http/correlation';
import type { Logger } from '../logging/logger';
import type { LogService, RecordedEvent } from '../logging/logService';
import { RateLimiter } from '../logging/rateLimiter';
import { computeStats } from '../logging/stats';

/**
 * The browser may only report frontend errors: it cannot forge backend.* entries.
 * Any `frontend.<zone>` is accepted (frontend.3d, frontend.runtime…), so a new zone never loses its errors.
 */
const CLIENT_COMPONENT = '^frontend(\\.[a-z0-9-]{1,30})?$';
const ANY_COMPONENT = '^(frontend(\\.[a-z0-9-]{1,30})?|backend\\.[a-z]{1,30})$';
const MAX_BATCH = 25;
const HEARTBEAT_MS = 15_000;
const sessionId = { type: 'string', pattern: '^[A-Za-z0-9_-]{6,64}$' } as const;

const clientEntry = {
  type: 'object',
  required: ['level', 'component', 'message'],
  additionalProperties: false,
  properties: {
    level: { type: 'string', enum: [...LOG_LEVELS] },
    component: { type: 'string', pattern: CLIENT_COMPONENT },
    message: { type: 'string', minLength: 1, maxLength: 2000 },
    context: { type: 'object' },
    requestId: { type: 'string', maxLength: 64 },
    clientTime: { type: 'string', maxLength: 40 },
    /** Same as clientTime: the name frontend/src/lib/logger.ts uses. */
    timestamp: { type: 'string', maxLength: 40 },
    breadcrumbs: { type: 'array', maxItems: 30, items: { type: 'object' } },
  },
} as const;

const querySchema = {
  type: 'object',
  properties: {
    since: { type: 'string', format: 'date-time' },
    until: { type: 'string', format: 'date-time' },
    days: { type: 'number', minimum: 0, maximum: 90 },
    component: { type: 'string', pattern: ANY_COMPONENT },
    level: { type: 'string', enum: [...LOG_LEVELS] },
    requestId: { type: 'string', maxLength: 64 },
    sessionId: { type: 'string', maxLength: 64 },
    fingerprint: { type: 'string', maxLength: 64 },
    q: { type: 'string', maxLength: 200 },
    limit: { type: 'integer', minimum: 1, maximum: 1000 },
    token: { type: 'string' },
  },
} as const;

export interface LogRoutesOptions extends AdminAccess {
  service: LogService;
  logger: Logger;
  /** Log entries one client IP may send per minute. */
  clientLogsPerMinute?: number;
}

type ClientEntry = ClientLogBatch['entries'][number];

export async function logRoutes(app: FastifyInstance, options: LogRoutesOptions) {
  const { service, logger } = options;
  const admin = adminGuard(options);
  const perMinute = options.clientLogsPerMinute ?? 120;
  const limiter = new RateLimiter(perMinute, perMinute / 60);
  const floodWarnings = new RateLimiter(1, 1 / 60);
  const streams = new Set<ServerResponse>();

  // navigator.sendBeacon posts text/plain (no CORS preflight possible): accept JSON in it.
  app.addContentTypeParser('text/plain', { parseAs: 'string' }, (_request, body, done) => {
    try {
      done(null, JSON.parse(String(body)));
    } catch {
      done(Object.assign(new Error('Body is not valid JSON'), { statusCode: 400 }), undefined);
    }
  });

  function ingest(request: FastifyRequest, entries: ClientEntry[], session?: string) {
    for (const { clientTime: time, timestamp, breadcrumbs, ...entry } of entries as (ClientEntry & { timestamp?: string })[]) {
      const clientTime = time ?? timestamp;
      service.record({
        ...entry,
        sessionId: session,
        context: {
          ...entry.context,
          ...(breadcrumbs?.length ? { breadcrumbs } : {}),
          ...(clientTime ? { clientTime } : {}),
          userAgent: request.headers['user-agent'],
        },
      } as NewLogEntry);
    }
  }

  function throttled(request: FastifyRequest, reply: FastifyReply, cost: number): boolean {
    const key = clientKey(request);
    if (limiter.take(key, cost)) return false;
    if (floodWarnings.take(key)) {
      logger.warn('backend.http', 'Client log flood throttled', { ip: key, perMinute });
    }
    void reply.status(429).send({ error: 'Too many log entries, slow down' });
    return true;
  }

  app.post<{ Body: ClientEntry }>(
    '/logs',
    { schema: { body: clientEntry }, bodyLimit: 32 * 1024 },
    async (request, reply) => {
      if (throttled(request, reply, 1)) return reply;
      ingest(request, [request.body], sessionIdOf(request));
      return reply.status(201).send({ accepted: 1 });
    },
  );

  app.post<{ Body: ClientLogBatch }>(
    '/logs/batch',
    {
      schema: {
        body: {
          type: 'object',
          required: ['sessionId', 'entries'],
          additionalProperties: false,
          properties: { sessionId, entries: { type: 'array', minItems: 1, maxItems: MAX_BATCH, items: clientEntry } },
        },
      },
      bodyLimit: 256 * 1024,
    },
    async (request, reply) => {
      const { entries } = request.body;
      if (throttled(request, reply, entries.length)) return reply;
      ingest(request, entries, request.body.sessionId);
      return reply.status(202).send({ accepted: entries.length });
    },
  );

  app.get<{ Querystring: LogQuery }>(
    '/logs',
    { schema: { querystring: querySchema }, preHandler: admin },
    async (request) => service.logs.query(request.query, service.now()),
  );

  app.get<{ Querystring: { hours?: number } }>(
    '/logs/stats',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: { hours: { type: 'integer', minimum: 1, maximum: 24 * 30 }, token: { type: 'string' } },
        },
      },
      preHandler: admin,
    },
    async (request) => computeStats(service, request.query.hours ?? 24 * 7),
  );

  app.get<{ Params: { sessionId: string } }>(
    '/logs/trace/:sessionId',
    { schema: { params: { type: 'object', properties: { sessionId } } }, preHandler: admin },
    async (request) => service.logs.trace(request.params.sessionId),
  );

  /** Server-Sent Events: every new entry, live. */
  app.get('/logs/stream', { preHandler: admin }, (request, reply) => {
    reply.hijack();
    const response = reply.raw;
    response.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    response.write(`retry: 3000\nevent: hello\ndata: ${JSON.stringify({ at: service.now().toISOString() })}\n\n`);

    const send = ({ entry, issue }: RecordedEvent) => {
      response.write(`event: entry\ndata: ${JSON.stringify({ entry, issue })}\n\n`);
    };
    const unsubscribe = service.subscribe(send);
    const heartbeat = setInterval(() => response.write(': ping\n\n'), HEARTBEAT_MS);
    heartbeat.unref();
    streams.add(response);

    request.raw.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      streams.delete(response);
    });
  });

  // Open streams never go idle: end them so the server can shut down.
  app.addHook('preClose', async () => {
    for (const response of streams) response.end();
  });
}
