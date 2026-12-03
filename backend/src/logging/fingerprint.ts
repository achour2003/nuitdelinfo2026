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

/**
 * First stack frame that belongs to our code, without line/column numbers
 * (they change with every edit) and without the machine-specific path.
 */
export function topFrame(stack: string | undefined): string | undefined {
  if (!stack) return undefined;
  // V8 frames look like "at fn (file:1:2)"; Firefox/Safari like "fn@file:1:2".
  const frames = stack
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at ') || /^[^\s]*@\S+:\d+/.test(line));
  const own = frames.find((line) => !/node_modules|node:internal|\(node:/.test(line)) ?? frames[0];
  if (!own) return undefined;
  return formatFrame(own);
}

/** "at fn (C:\a\src\db\x.ts:9:1)" → "at fn (db/x.ts)". */
function formatFrame(frame: string): string {
  const paren = /^at (.+) \((.+)\)$/.exec(frame);
  if (paren) return `at ${paren[1]} (${shortLocation(paren[2])})`;
  if (frame.startsWith('at ')) return `at ${shortLocation(frame.slice(3))}`;
  const at = frame.indexOf('@');
  return `${frame.slice(0, at)}@${shortLocation(frame.slice(at + 1))}`;
}

function shortLocation(location: string): string {
  const path = location
    .replace(/\\/g, '/')
    .replace(/(:\d+){1,2}$/, '')
    .replace(/\?.*$/, '');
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
