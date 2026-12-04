import { randomUUID } from 'node:crypto';
import type { FastifyRequest, RawRequestDefaultExpression } from 'fastify';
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
