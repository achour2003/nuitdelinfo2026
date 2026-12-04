import type { FastifyInstance } from 'fastify';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { sessionIdOf } from '../http/correlation';
import type { Database } from '../db/database';
import { describeError, type Logger } from '../logging/logger';

const AI_TIMEOUT_MS = 300;

/** What the companion says when its AI brain is out: the degraded mode the player keeps. */
export const SCRIPTED_FALLBACK = 'My circuits are a little slow today. Look closely at the objects in this room: each one has a story.';

/** A provider that accepts the call and never answers, like an overloaded AI API. */
async function silentProvider(): Promise<Server> {
  const server = createServer(() => undefined);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

/**
 * Triggers real errors on purpose, for the défi D live demo:
 * "trigger an error → find it in /admin/logs in under a minute".
 * One per level: route handler, database, external AI API.
 * Only registered when ENABLE_DEBUG_ROUTES=true.
 */
export async function debugRoutes(app: FastifyInstance, { db, logger }: { db: Database; logger: Logger }) {
  app.get<{ Querystring: { kind?: 'handler' | 'db' | 'ai' } }>(
    '/debug/error',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: { kind: { type: 'string', enum: ['handler', 'db', 'ai'] } },
        },
      },
    },
    async (request) => {
      if (request.query.kind === 'db') {
        return db.all('SELECT * FROM table_that_does_not_exist');
      }
      if (request.query.kind === 'ai') {
        return askSilentProvider(logger.with({ requestId: request.id, sessionId: sessionIdOf(request) }));
      }
      throw new Error('Simulated handler crash (debug route)');
    },
  );
}

/** A real HTTP call that times out, logged like the AI proxy does, and answered with the fallback. */
async function askSilentProvider(logger: Logger) {
  const provider = await silentProvider();
  const { port } = provider.address() as AddressInfo;
  const url = `http://127.0.0.1:${port}/v1/messages`;
  try {
    // The provider never answers, so the call always ends in the timeout.
    const error = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(AI_TIMEOUT_MS) }).catch(
      (reason: unknown) => reason,
    );
    logger.error('backend.ai', `AI request timed out after ${AI_TIMEOUT_MS}ms, used scripted fallback`, {
      provider: 'debug (silent local server)',
      timeoutMs: AI_TIMEOUT_MS,
      error: describeError(error),
    });
    return { answer: SCRIPTED_FALLBACK, degraded: true };
  } finally {
    provider.closeAllConnections();
    provider.close();
  }
}
