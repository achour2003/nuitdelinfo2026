import type { FastifyInstance } from 'fastify';
import {
  ERA_IDS,
  type EraId,
  type ProgressUpdate,
  type ScoreResult,
  type ScoreSubmission,
} from '../../../shared/types';
import { COMPONENTS, INNOVATIONS } from '../game/data';
import { applyUpdate, earnComponent, newProgress } from '../game/progress';
import type { ProgressRepository, ScoreRepository } from '../game/repositories';
import type { Logger } from '../logging/logger';

const playerId = { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' } as const;
const era = { type: 'string', enum: [...ERA_IDS] } as const;

export interface GameRoutesOptions {
  progress: ProgressRepository;
  scores: ScoreRepository;
  logger: Logger;
  now?: () => Date;
}

export async function gameRoutes(app: FastifyInstance, options: GameRoutesOptions) {
  const { progress, scores, logger } = options;
  const now = options.now ?? (() => new Date());

  app.get<{ Querystring: { era?: EraId } }>(
    '/innovations',
    { schema: { querystring: { type: 'object', properties: { era } } } },
    async (request) =>
      request.query.era ? INNOVATIONS.filter((i) => i.era === request.query.era) : INNOVATIONS,
  );

  app.get('/components', async () => COMPONENTS);

  app.get<{ Params: { playerId: string } }>(
    '/progress/:playerId',
    { schema: { params: { type: 'object', properties: { playerId } } } },
    async (request) =>
      progress.find(request.params.playerId) ?? newProgress(request.params.playerId, now()),
  );

  app.post<{ Params: { playerId: string }; Body: ProgressUpdate }>(
    '/progress/:playerId',
    {
      schema: {
        params: { type: 'object', properties: { playerId } },
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            currentEra: era,
            componentsEarned: { type: 'array', items: { type: 'string' }, maxItems: 20 },
            aiEnabled: { type: 'boolean' },
          },
        },
      },
    },
    async (request) => {
      const id = request.params.playerId;
      const current = progress.find(id) ?? newProgress(id, now());
      const updated = applyUpdate(current, request.body, now());
      progress.save(updated);
      if (updated.finished && !current.finished) {
        logger.info('backend.progress', 'Player repaired the prototype (2046 ending)', { playerId: id });
      }
      return updated;
    },
  );

  app.post<{ Body: ScoreSubmission }>(
    '/score',
    {
      schema: {
        body: {
          type: 'object',
          required: ['playerId', 'era', 'score', 'bricksBroken', 'durationMs', 'won'],
          additionalProperties: false,
          properties: {
            playerId,
            era,
            score: { type: 'integer', minimum: 0, maximum: 1_000_000 },
            bricksBroken: { type: 'integer', minimum: 0, maximum: 10_000 },
            durationMs: { type: 'integer', minimum: 0, maximum: 24 * 60 * 60 * 1000 },
            won: { type: 'boolean' },
          },
        },
      },
    },
    async (request, reply): Promise<ScoreResult> => {
      const submission = request.body;
      const entry = scores.insert(submission, now());
      let current = progress.find(submission.playerId) ?? newProgress(submission.playerId, now());
      let componentUnlocked: string | undefined;

      if (submission.won) {
        const result = earnComponent(current, submission.era, now());
        current = result.progress;
        componentUnlocked = result.earned;
        progress.save(current);
        if (componentUnlocked) {
          logger.info('backend.score', 'Component unlocked by casse-site', {
            playerId: submission.playerId,
            era: submission.era,
            component: componentUnlocked,
          });
        }
      }

      reply.status(201);
      return { entry, progress: current, ...(componentUnlocked ? { componentUnlocked } : {}) };
    },
  );

  app.get<{ Querystring: { era: EraId; limit?: number } }>(
    '/score',
    {
      schema: {
        querystring: {
          type: 'object',
          required: ['era'],
          properties: { era, limit: { type: 'integer', minimum: 1, maximum: 50 } },
        },
      },
    },
    async (request) => scores.top(request.query.era, request.query.limit ?? 10),
  );
}
