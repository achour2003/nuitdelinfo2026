import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ERA_IDS, ERA_RULES, type EraId } from '../../../shared/catalog';
import type { Component, PlayerDetail, ProgressSnapshot, RefereeVerdict, ScoreSubmission, Trust } from '../../../shared/types';
import { CHEAT_RULES } from '../game/referee';
import type { RefereeService } from '../game/refereeService';
import { adminGuard, playerIdOf, sessionIdOf, type AdminAccess } from '../http/correlation';

const playerId = { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' } as const;
const era = { type: 'string', enum: [...ERA_IDS] } as const;
const ids = { type: 'array', items: { type: 'string', maxLength: 64 }, maxItems: 64 } as const;

const snapshotSchema = {
  type: 'object',
  required: ['currentEra', 'discovered', 'componentsEarned'],
  properties: { playerId, currentEra: era, discovered: ids, componentsEarned: ids, aiEnabled: { type: 'boolean' } },
} as const;

const scoreSchema = {
  type: 'object',
  required: ['game', 'era', 'score', 'won'],
  properties: {
    playerId,
    game: { type: 'string', maxLength: 40 },
    era,
    score: { type: 'integer', minimum: 0, maximum: 1_000_000 },
    won: { type: 'boolean' },
    durationMs: { type: 'integer', minimum: 0, maximum: 24 * 60 * 60 * 1000 },
  },
} as const;

export const COMPONENTS: Component[] = ERA_RULES.map((rules) => ({ id: rules.component.id, era: rules.id, name: rules.component.name }));

export interface GameRoutesOptions extends AdminAccess {
  referee: RefereeService;
}

const correlation = (request: FastifyRequest) => ({ requestId: request.id, sessionId: sessionIdOf(request) });

/**
 * Game sync and the anti-cheat referee.
 * Rejected moves answer 409 (progress) or 422 (score) with the findings; the server keeps the last legal state.
 */
export async function gameRoutes(app: FastifyInstance, options: GameRoutesOptions) {
  const { referee } = options;
  const admin = adminGuard(options);

  app.get('/components', async () => COMPONENTS);

  app.get<{ Params: { playerId: string } }>(
    '/progress/:playerId',
    { schema: { params: { type: 'object', properties: { playerId } } } },
    async (request) => referee.summary(request.params.playerId),
  );

  const sync = async (
    request: FastifyRequest<{ Body: ProgressSnapshot; Params: { playerId?: string } }>,
    reply: { status: (code: number) => unknown },
  ): Promise<RefereeVerdict> => {
    const id = playerIdOf(request, request.params.playerId ?? request.body.playerId);
    const result = referee.progress(id, request.body, correlation(request));
    if (result.verdict === 'rejected') reply.status(409);
    return result;
  };
  app.post<{ Body: ProgressSnapshot; Params: { playerId?: string } }>('/progress', { schema: { body: snapshotSchema } }, sync);
  app.post<{ Body: ProgressSnapshot; Params: { playerId?: string } }>(
    '/progress/:playerId',
    { schema: { body: snapshotSchema, params: { type: 'object', properties: { playerId } } } },
    sync,
  );

  app.post<{ Body: ScoreSubmission }>('/score', { schema: { body: scoreSchema } }, async (request, reply) => {
    const id = playerIdOf(request, request.body.playerId);
    const result = referee.score(id, request.body, correlation(request));
    reply.status(result.verdict === 'rejected' ? 422 : 201);
    return result;
  });

  app.get<{ Querystring: { era: EraId; limit?: number } }>(
    '/score',
    {
      schema: {
        querystring: { type: 'object', required: ['era'], properties: { era, limit: { type: 'integer', minimum: 1, maximum: 50 } } },
      },
    },
    async (request) => referee.scores.top(request.query.era, request.query.limit ?? 10),
  );

  // ---------- admin: the referee's view for Chronoscope ----------

  app.get<{ Querystring: { trust?: Trust; limit?: number } }>(
    '/players',
    {
      preHandler: admin,
      schema: {
        querystring: {
          type: 'object',
          properties: {
            trust: { type: 'string', enum: ['clean', 'suspicious', 'blocked'] },
            limit: { type: 'integer', minimum: 1, maximum: 500 },
            token: { type: 'string' },
          },
        },
      },
    },
    async (request) => referee.players.list({ trust: request.query.trust, limit: request.query.limit ?? 100 }),
  );

  app.get<{ Params: { playerId: string } }>(
    '/players/:playerId',
    { preHandler: admin, schema: { params: { type: 'object', properties: { playerId } } } },
    async (request, reply): Promise<PlayerDetail | undefined> => {
      const summary = referee.players.summary(request.params.playerId);
      if (!summary) {
        await reply.status(404).send({ error: 'Unknown player' });
        return undefined;
      }
      return { ...summary, trace: referee.players.trace(request.params.playerId) };
    },
  );

  app.get<{ Querystring: { hours?: number } }>(
    '/anticheat',
    {
      preHandler: admin,
      schema: {
        querystring: {
          type: 'object',
          properties: { hours: { type: 'integer', minimum: 1, maximum: 24 * 30 }, token: { type: 'string' } },
        },
      },
    },
    async (request) => {
      const since = new Date(referee.now().getTime() - (request.query.hours ?? 24) * 3_600_000).toISOString();
      const flagged = referee.players.flagged(since, 200);
      const byRule = new Map<string, number>();
      for (const move of flagged) for (const f of move.findings) byRule.set(f.rule, (byRule.get(f.rule) ?? 0) + 1);
      const rules = Object.values(CHEAT_RULES).map((rule) => ({ ...rule, count: byRule.get(rule.id) ?? 0 }));
      return { since, ...referee.players.counts(since), rules, recent: flagged.slice(0, 30) };
    },
  );
}
