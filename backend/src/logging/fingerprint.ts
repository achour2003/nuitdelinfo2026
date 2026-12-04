import { createHash } from 'node:crypto';
import type { LogComponent } from '../../../shared/types';

/**
 * Groups occurrences of "the same error" into one issue.
 * Two errors match when they come from the same component, have the same error type,
 * the same message once variable parts (ids, numbers, urls…) are masked,
 * and fail at the same place in the code.
 */

const MASKS: ReadonlyArray<[RegExp, string]> = [
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<id>'],
  [/https?:\/\/[^\s'")]+/g, '<url>'],
  [/\b0x[0-9a-f]+\b/gi, '<hex>'],
  [/\b[0-9a-f]{12,}\b/gi, '<id>'],
  [/'[^']*'|"[^"]*"|`[^`]*`/g, '<str>'],
  [/\b(req|sess|player|p)-[A-Za-z0-9_-]+/g, '$1-<id>'],
  [/\d+(\.\d+)?/g, '<n>'],
];

export function normalizeMessage(message: string): string {
  let result = message;
  for (const [pattern, replacement] of MASKS) result = result.replace(pattern, replacement);
  return result.replace(/\s+/g, ' ').trim().slice(0, 300);
}

const MAX_STACK = 8000; // the stack comes from the client: only this much of it is read

/**
 * First stack frame that belongs to our code, without line/column numbers
 * (they change with every edit) and without the machine-specific path.
 * The stack is user-provided: string operations only, no backtracking regex (ReDoS).
 */
export function topFrame(stack: string | undefined): string | undefined {
  if (!stack) return undefined;
  // V8 frames look like "at fn (file:1:2)"; Firefox/Safari like "fn@file:1:2".
  const frames = stack
    .slice(0, MAX_STACK)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at ') || isAtFrame(line));
  const own = frames.find((line) => !/node_modules|node:internal|\(node:/.test(line)) ?? frames[0];
  if (!own) return undefined;
  return formatFrame(own);
}

/** "fn@file:1:2": no space before the "@", then a ":<digit>" in the location after it. */
function isAtFrame(line: string): boolean {
  const at = line.indexOf('@');
  if (at < 0 || /\s/.test(line.slice(0, at))) return false;
  const location = line.slice(at + 1).split(/\s/)[0];
  for (let i = 1; i < location.length - 1; i++) {
    if (location[i] === ':' && /\d/.test(location[i + 1])) return true;
  }
  return false;
}

/** "at fn (C:\a\src\db\x.ts:9:1)" → "at fn (db/x.ts)". */
function formatFrame(frame: string): string {
  if (frame.startsWith('at ')) {
    const open = frame.lastIndexOf(' (');
    if (open > 3 && frame.endsWith(')')) {
      return `at ${frame.slice(3, open)} (${shortLocation(frame.slice(open + 2, -1))})`;
    }
    return `at ${shortLocation(frame.slice(3))}`;
  }
  const at = frame.indexOf('@');
  return `${frame.slice(0, at)}@${shortLocation(frame.slice(at + 1))}`;
}

function shortLocation(location: string): string {
  let path = location.split('\\').join('/');
  // Drops ":line" then ":column", then a cache-busting "?query".
  for (let i = 0; i < 2; i++) {
    const colon = path.lastIndexOf(':');
    if (colon < 0 || !/^\d+$/.test(path.slice(colon + 1))) break;
    path = path.slice(0, colon);
  }
  const query = path.indexOf('?');
  if (query >= 0) path = path.slice(0, query);
  return path.split('/').filter(Boolean).slice(-2).join('/');
}

interface FingerprintInput {
  component: LogComponent;
  message: string;
  context?: Record<string, unknown>;
}

export function errorDetails(context: Record<string, unknown> | undefined): { name?: string; stack?: string } {
  const nested = context?.error;
  const source = nested && typeof nested === 'object' ? (nested as Record<string, unknown>) : context;
  return {
    name: typeof source?.name === 'string' ? source.name : undefined,
    stack: typeof source?.stack === 'string' ? source.stack : undefined,
  };
}

export function fingerprintOf({ component, message, context }: FingerprintInput): string {
  const { name, stack } = errorDetails(context);
  const parts = [component, name ?? '', normalizeMessage(message), topFrame(stack) ?? ''];
  return createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 12);
}
