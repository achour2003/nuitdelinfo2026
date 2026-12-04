/**
 * Browser tab session id, sent as `x-session-id` (shared/types.ts SESSION_HEADER) on every
 * API call and error report, so the admin can join frontend and backend events (défi D).
 * Format accepted by the backend: [A-Za-z0-9_-]{6,64}.
 */
export const SESSION_HEADER = 'x-session-id';
const SLOT = 'tempora.session';

function newId(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto?.getRandomValues?.(bytes);
  const rand = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('');
  return `s_${rand || Date.now().toString(36)}`.slice(0, 64);
}

let cached: string | null = null;
export function sessionId(): string {
  if (cached) return cached;
  try {
    cached = globalThis.sessionStorage?.getItem(SLOT) ?? null;
    if (!cached || !/^[A-Za-z0-9_-]{6,64}$/.test(cached)) {
      cached = newId();
      globalThis.sessionStorage?.setItem(SLOT, cached);
    }
  } catch {
    cached = cached ?? newId();
  }
  return cached;
}
