import type { FastifyInstance } from 'fastify';
import type { Database } from '../db/database';

/**
 * Triggers real errors on purpose, for the défi D live demo:
 * "trigger an error → find it in /admin/logs in under a minute".
 * Only registered when ENABLE_DEBUG_ROUTES=true.
 */
export async function debugRoutes(app: FastifyInstance, { db }: { db: Database }) {
  app.get<{ Querystring: { kind?: 'handler' | 'db' } }>(
    '/debug/error',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: { kind: { type: 'string', enum: ['handler', 'db'] } },
        },
      },
    },
    async (request) => {
      if (request.query.kind === 'db') {
        return db.all('SELECT * FROM table_that_does_not_exist');
      }
      throw new Error('Simulated handler crash (debug route)');
    },
  );
}
