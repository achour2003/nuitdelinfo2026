/**
 * Thin client for OUR backend. The browser never calls Anthropic directly and
 * never sees an API key (défi A). Every failure is logged (défi D).
 */
import { errorContext, logger } from './logger';

export function apiBase(): string {
  return import.meta.env?.VITE_API_BASE ?? '/api';
}

export async function postJson<T>(path: string, body: unknown, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${apiBase()}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`POST ${path} -> HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export interface AskRequest {
  question: string;
  era: string;
  context?: string;
}

export interface AskResponse {
  answer: string;
  usedAI: boolean;
  calls: number;
}

export async function askBackend(req: AskRequest): Promise<AskResponse> {
  try {
    return await postJson<AskResponse>('/ai/ask', req, 10000);
  } catch (err) {
    logger.warn('frontend.ai', 'AI proxy unreachable, using local fallback', { ...errorContext(err), era: req.era });
    throw err;
  }
}

let progressFailureLogged = false;
export async function saveProgressRemote(progress: unknown): Promise<void> {
  try {
    await postJson('/progress', progress, 4000);
    progressFailureLogged = false;
  } catch (err) {
    if (!progressFailureLogged) {
      progressFailureLogged = true;
      logger.warn('frontend.progress', 'Could not save progress to backend (kept locally)', errorContext(err));
    }
  }
}

export async function postScore(score: { game: string; score: number; won: boolean; era: string }): Promise<void> {
  try {
    await postJson('/score', score, 4000);
  } catch (err) {
    logger.warn('frontend.score', 'Could not send score to backend', { ...errorContext(err), ...score });
  }
}
