import type { FastifyInstance } from 'fastify';
import { ASK_INTENTS, ERAS, FEEDBACK_RATINGS, type AskRequest, type FeedbackRequest } from '../../../shared/ai';
import { ask, type AskDeps } from '../ai/ask';
import { AI_COMPONENT } from '../ai/log';
import { copiloteMeta } from '../ai/meta';
import type { AiStatsTracker } from '../mlops/stats';

const text = (maxLength: number) => ({ type: 'string', maxLength });

/** Body of POST /ai/ask: Fastify answers 400 on anything else. */
const askSchema = {
  body: {
    type: 'object',
    required: ['question', 'era'],
    additionalProperties: false,
    properties: {
      question: { type: 'string', minLength: 1, maxLength: 500, pattern: '\\S' },
      era: { type: 'string', enum: ERAS },
      intent: { type: 'string', enum: ASK_INTENTS },
      context: text(500),
      history: {
        type: 'array',
        maxItems: 20,
        items: {
          type: 'object',
          required: ['role', 'text'],
          additionalProperties: false,
          properties: { role: { type: 'string', enum: ['player', 'companion'] }, text: text(500) },
        },
      },
    },
  },
};

/** Body of POST /ai/feedback. */
const feedbackSchema = {
  body: {
    type: 'object',
    required: ['id', 'rating'],
    additionalProperties: false,
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 64 },
      rating: { type: 'string', enum: FEEDBACK_RATINGS },
    },
  },
};

export interface AiRouteDeps extends AskDeps {
  stats: AiStatsTracker;
}

/** Companion routes. Every AI call goes through here: the browser never holds a key (hard rule #1). */
export function registerAiRoutes(app: FastifyInstance, deps: AiRouteDeps): void {
  const { stats, log } = deps;

  app.post<{ Body: AskRequest }>('/ai/ask', { schema: askSchema }, async (request) => {
    const res = await ask(request.body, deps);
    stats.recordAnswer(res);
    return res;
  });

  // 👍/👎 on one answer: the player's verdict, counted for the MLOps loop.
  app.post<{ Body: FeedbackRequest }>('/ai/feedback', { schema: feedbackSchema }, async (request, reply) => {
    const { id, rating } = request.body;
    if (!stats.recordFeedback(id, rating)) return reply.code(404).send({ error: 'unknown answer id' });
    log.info(AI_COMPONENT, 'answer rated', { rating });
    return reply.code(204).send();
  });

  // AI calls per player action and ratings, for the "How our copilot works" page.
  app.get('/ai/stats', async () => stats.snapshot());

  // Engine, data sent, known limits and the jury queries, for the same page.
  app.get('/ai/meta', async () => copiloteMeta(deps.engine.id, stats));
}
