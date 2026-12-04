/**
 * Client of the companion API (défi A). Mirrors `shared/ai.ts` from the backend
 * (Oussama, #102–#108): keep both in step. The browser only talks to our backend
 * through the relative /api prefix — never to Anthropic, never with a key.
 */
import type { EraId } from '../game/types';
import { apiBase, getJson, postJson } from './api';
import { errorContext, logger } from './logger';
import { SESSION_HEADER, sessionId } from './session';

/** The companion API names eras by year: `e2006` → `2006`. */
export type ApiEra = '2006' | '2016' | '2026' | '2036';
export const toApiEra = (id: EraId): ApiEra => id.slice(1) as ApiEra;

export const ASK_INTENTS = ['explain', 'diagnose', 'repair', 'hint'] as const;
export type AskIntent = (typeof ASK_INTENTS)[number];

export interface ChatTurn {
  role: 'player' | 'companion';
  text: string;
}

export interface AskRequest {
  question: string;
  era: ApiEra;
  intent?: AskIntent;
  context?: string;
  history?: ChatTurn[];
}

export type AnswerSource = 'ai' | 'fallback' | 'refused';

export interface AskResponse {
  id: string;
  answer: string;
  usedAI: boolean;
  source: AnswerSource;
  calls: number;
  uncertainty: string;
}

export type FeedbackRating = 'up' | 'down';

/** Backend limits (Fastify schema): question ≤ 500, context ≤ 500, history ≤ 20 turns, 6 used. */
export const LIMITS = { question: 500, context: 500, history: 6, turn: 500 } as const;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Build a request that always passes the backend schema. */
export function buildAskRequest(input: {
  question: string;
  era: EraId;
  intent?: AskIntent;
  context?: string;
  history?: ChatTurn[];
}): AskRequest {
  const req: AskRequest = { question: clip(input.question.trim(), LIMITS.question), era: toApiEra(input.era) };
  if (input.intent) req.intent = input.intent;
  if (input.context) req.context = clip(input.context, LIMITS.context);
  const history = (input.history ?? []).filter((t) => t.text.trim()).slice(-LIMITS.history);
  if (history.length) req.history = history.map((t) => ({ role: t.role, text: clip(t.text, LIMITS.turn) }));
  return req;
}

export async function askCompanion(req: AskRequest): Promise<AskResponse> {
  try {
    return await postJson<AskResponse>('/ai/ask', req, 12000);
  } catch (err) {
    logger.warn('frontend.ai', 'AI proxy unreachable, using local fallback', { ...errorContext(err), era: req.era, intent: req.intent });
    throw err;
  }
}

/** 👍 / 👎 on one answer (`POST /ai/feedback`, 204). Best effort: never blocks the player. */
export async function sendFeedback(id: string, rating: FeedbackRating): Promise<boolean> {
  try {
    const res = await fetch(`${apiBase()}/ai/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [SESSION_HEADER]: sessionId() },
      body: JSON.stringify({ id, rating }),
    });
    if (!res.ok) throw new Error(`POST /ai/feedback -> HTTP ${res.status}`);
    return true;
  } catch (err) {
    logger.warn('frontend.ai', 'Could not send answer feedback', { ...errorContext(err), rating });
    return false;
  }
}

/** `GET /ai/meta`: what the server really runs (the page must not guess it). */
export interface CopiloteMeta {
  engine: string;
  aiEnabled: boolean;
  dataSent: string;
  callsPerAction: number;
  knownLimits: string[];
}

/** `GET /ai/stats`: AI calls per player action and 👍/👎, measured by the server. */
export interface AiStats {
  actions: number;
  aiCalls: number;
  callsPerAction: number;
  bySource: Record<AnswerSource, number>;
  feedback: Record<FeedbackRating, number>;
}

export const fetchCopiloteMeta = () => getJson<CopiloteMeta>('/ai/meta');
export const fetchAiStats = () => getJson<AiStats>('/ai/stats');

/** Readable name of a server engine id (`family:model`). */
export function engineLabel(engine: string): string {
  const family = engine.split(':')[0];
  const model = engine.slice(family.length + 1);
  switch (family) {
    case 'anthropic':
      return `Claude (Anthropic), modèle ${model}`;
    case 'foundry':
      return `${model} (Microsoft Foundry, Azure)`;
    case 'ollama':
      return `${model} (Ollama, hébergé par nous)`;
    default:
      return 'aucun modèle : le cerveau scripté de Tiko répond (mode dégradé)';
  }
}
