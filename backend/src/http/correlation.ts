import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest, RawRequestDefaultExpression } from 'fastify';
import { PLAYER_HEADER, REQUEST_HEADER, SESSION_HEADER } from '../../../shared/types';

const ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;
/** Same rule as the playerId route parameter: ids chosen by the game itself may be short. */
const PLAYER_ID = /^[A-Za-z0-9_-]{1,64}$/;

function header(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  return first && ID_PATTERN.test(first) ? first : undefined;
}

/** Reuses a well-formed incoming x-request-id (so the browser can join), else makes one. */
export function generateRequestId(raw: RawRequestDefaultExpression): string {
  return header(raw.headers[REQUEST_HEADER]) ?? `req-${randomUUID().slice(0, 8)}`;
}

/** The browser tab's session id, if the frontend sent a well-formed one. */
export function sessionIdOf(request: FastifyRequest): string | undefined {
  return header(request.headers[SESSION_HEADER]);
}

/**
 * Who is playing: the body's playerId, else the x-player-id header, else the tab session.
 * A browser that sends none of them gets a stable anonymous id from its address and user agent:
 * good enough to referee, but two players on the same network and browser would share it.
 */
export function playerIdOf(request: FastifyRequest, fromBody?: string): string {
  const given = fromBody ?? request.headers[PLAYER_HEADER];
  const candidate = Array.isArray(given) ? given[0] : given;
  if (candidate && PLAYER_ID.test(candidate)) return candidate;
  const known = sessionIdOf(request);
  if (known) return known;
  const agent = String(request.headers['user-agent'] ?? '');
  return `anon-${createHash('sha1').update(`${clientKey(request)}|${agent}`).digest('hex').slice(0, 10)}`;
}

export function clientKey(request: FastifyRequest): string {
  return request.ip || 'unknown';
}

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Guards admin data when ADMIN_TOKEN is set. The token comes from the
 * x-admin-token header, or `?token=` for EventSource, which cannot send headers.
 */
export function adminGuard(token: string | undefined) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!token) return;
    const query = request.query as Record<string, unknown> | undefined;
    const given = request.headers['x-admin-token'] ?? query?.token;
    if (typeof given !== 'string' || !sameSecret(given, token)) {
      await reply.status(401).send({ error: 'Admin token required' });
    }
  };
}
