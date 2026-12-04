import type { FastifyInstance } from 'fastify';
import { ASK_INTENTS, ERAS, type AskRequest } from '../../../shared/ai';
import { ask, type AskDeps } from '../ai/ask';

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

/** Companion routes. Every AI call goes through here: the browser never holds a key (hard rule #1). */
export function registerAiRoutes(app: FastifyInstance, deps: AskDeps): void {
  app.post<{ Body: AskRequest }>('/ai/ask', { schema: askSchema }, async (request) => ask(request.body, deps));
}
