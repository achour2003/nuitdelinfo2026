import { randomUUID, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest, RawRequestDefaultExpression } from 'fastify';
import { REQUEST_HEADER, SESSION_HEADER } from '../../../shared/types';

const ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;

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
