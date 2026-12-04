/**
 * Strips secrets and personal data before anything is stored.
 * Logs are read by people who should not see API keys, tokens or emails.
 */

/** Keys whose value is always hidden, compared without case or separators. */
const SECRET_KEY_SUFFIXES = ['password', 'passwd', 'secret', 'token', 'apikey', 'authorization', 'cookie'];

const TEXT_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/sk-ant-[A-Za-z0-9_-]{8,}/g, '[redacted-key]'],
  [/\bsk-[A-Za-z0-9]{20,}/g, '[redacted-key]'],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]'],
  // The admin token may travel in the query string (EventSource cannot send headers).
  [/([?&](?:token|access_token|api_?key)=)[^&#\s]*/gi, '$1[redacted]'],
];

const MAX_DEPTH = 6;
const MAX_ARRAY = 50;
const MAX_STRING = 4000;

export const REDACTED = '[redacted]';

export function isSecretKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z]/g, '');
  return SECRET_KEY_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

export function redactText(text: string): string {
  let result = text.length > MAX_STRING ? `${text.slice(0, MAX_STRING)}…` : text;
  for (const [pattern, replacement] of TEXT_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

/** Returns a redacted, JSON-safe copy. Cuts deep nesting and long arrays. */
export function redactValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redactText(value);
  if (value === null || typeof value !== 'object') {
    return typeof value === 'bigint' || typeof value === 'function' || typeof value === 'symbol'
      ? String(value)
      : value;
  }
  if (depth >= MAX_DEPTH) return '[too deep]';
  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ARRAY).map((item) => redactValue(item, depth + 1));
    return value.length > MAX_ARRAY ? [...items, `[+${value.length - MAX_ARRAY} more]`] : items;
  }
  // Keys come from the client: fromEntries keeps "__proto__" a plain key, not the prototype.
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, isSecretKey(key) ? REDACTED : redactValue(child, depth + 1)]),
  );
}
