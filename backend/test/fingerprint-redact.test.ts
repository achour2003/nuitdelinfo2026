import { describe, expect, it } from 'vitest';
import { errorDetails, fingerprintOf, normalizeMessage, topFrame } from '../src/logging/fingerprint';
import { isSecretKey, REDACTED, redactText, redactValue } from '../src/logging/redact';

describe('topFrame', () => {
  it('keeps the function and the last two path parts, without line numbers', () => {
    const windows = 'DbError: x\n    at Database.wrap (C:\\Users\\a b\\backend\\src\\db\\database.ts:99:13)';
    const linux = 'DbError: x\n    at Database.wrap (/home/ci/app/backend/src/db/database.ts:12:1)';
    expect(topFrame(windows)).toBe('at Database.wrap (db/database.ts)');
    expect(topFrame(linux)).toBe(topFrame(windows));
  });

  it('handles browser urls with cache-busting queries and skips node_modules', () => {
    const stack =
      'Error: y\n    at node_modules/babylon/loader.js:1:1\n    at loadRoom (http://localhost:5173/src/scenes/eraRoom.ts?t=1712:42:9)';
    expect(topFrame(stack)).toBe('at loadRoom (scenes/eraRoom.ts)');
  });

  it('reads Firefox-style frames', () => {
    expect(topFrame('loadRoom@http://localhost:5173/src/scenes/eraRoom.ts:42:9')).toBe('loadRoom@scenes/eraRoom.ts');
  });

  it('returns undefined without a usable stack', () => {
    expect(topFrame(undefined)).toBeUndefined();
    expect(topFrame('just a message')).toBeUndefined();
    expect(topFrame('user@example')).toBeUndefined();
    expect(topFrame('two words@file.js:1')).toBeUndefined();
    // Frames without a function name or without a line number are still read.
    expect(topFrame('Error\n    at /srv/app/backend/src/server.ts:3:7')).toBe('at src/server.ts');
    expect(topFrame('Error\n    at main (/srv/app/backend/src/server.ts)')).toBe('at main (src/server.ts)');
    expect(topFrame('@http://localhost:5173/src/main.tsx:8:1')).toBe('@src/main.tsx');
  });

  it('stays fast on hostile stacks sent by a client', () => {
    const hostile = ['@'.repeat(50_000), `at a (${'a (a'.repeat(20_000)}`, `at x (${'?'.repeat(50_000)})`, `at ${':1'.repeat(30_000)}`];
    const start = performance.now();
    for (const stack of hostile) topFrame(stack);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('normalizeMessage', () => {
  it('masks ids, numbers, urls and quoted values', () => {
    expect(
      normalizeMessage(
        'Failed to load "/models/2016/phone.glb" after 3 tries (req-a1b2) at https://cdn.x/y?z=1 id 550e8400-e29b-41d4-a716-446655440000',
      ),
    ).toBe('Failed to load <str> after <n> tries (req-<id>) at <url> id <id>');
  });
});

describe('fingerprintOf', () => {
  const base = { component: 'frontend.scene' as const, message: 'WebGL context lost after 12 frames' };

  it('is stable across variable parts', () => {
    expect(fingerprintOf(base)).toBe(fingerprintOf({ ...base, message: 'WebGL context lost after 97 frames' }));
    expect(fingerprintOf(base)).toMatch(/^[0-9a-f]{12}$/);
  });

  it('differs by component, error type and code location', () => {
    expect(fingerprintOf(base)).not.toBe(fingerprintOf({ ...base, component: 'frontend' }));
    expect(fingerprintOf({ ...base, context: { error: { name: 'TypeError' } } })).not.toBe(
      fingerprintOf({ ...base, context: { error: { name: 'RangeError' } } }),
    );
    expect(fingerprintOf({ ...base, context: { stack: 'E\n    at a (/x/a.ts:1:1)' } })).not.toBe(
      fingerprintOf({ ...base, context: { stack: 'E\n    at b (/x/b.ts:1:1)' } }),
    );
  });

  it('reads error details from context or context.error', () => {
    expect(errorDetails({ name: 'TypeError', stack: 's' })).toEqual({ name: 'TypeError', stack: 's' });
    expect(errorDetails({ error: { name: 'DbError' } })).toEqual({ name: 'DbError', stack: undefined });
    expect(errorDetails(undefined)).toEqual({ name: undefined, stack: undefined });
  });
});

describe('redaction', () => {
  it('recognises secret keys but not look-alikes', () => {
    for (const key of ['password', 'apiKey', 'x-admin-token', 'Authorization', 'accessToken', 'cookie']) {
      expect(isSecretKey(key)).toBe(true);
    }
    for (const key of ['inputTokens', 'sessionId', 'message', 'tokenCount']) {
      expect(isSecretKey(key)).toBe(false);
    }
  });

  it('masks keys, bearer tokens, API keys and emails in text', () => {
    expect(redactText('key sk-ant-api03-abcdefghijkl and Bearer abc.def from jo@mail.fr')).toBe(
      'key [redacted-key] and Bearer [redacted] from [email]',
    );
  });

  it('hides a token passed in the query string', () => {
    expect(redactText('/logs/stream?token=s3cret&x=1')).toBe('/logs/stream?token=[redacted]&x=1');
    expect(redactText('/issues?status=open&api_key=k')).toBe('/issues?status=open&api_key=[redacted]');
  });

  it('walks nested values and caps size', () => {
    const deep: Record<string, unknown> = {};
    let cursor = deep;
    for (let i = 0; i < 10; i++) cursor = cursor.next = {} as Record<string, unknown>;

    const result = redactValue({
      headers: { authorization: 'Bearer x', accept: 'json' },
      list: Array.from({ length: 60 }, (_, i) => i),
      big: 10n,
      fn: () => 1,
      deep,
    }) as Record<string, unknown>;

    expect(result.headers).toEqual({ authorization: REDACTED, accept: 'json' });
    expect((result.list as unknown[]).at(-1)).toBe('[+10 more]');
    expect(result.big).toBe('10');
    expect(typeof result.fn).toBe('string');
    expect(JSON.stringify(result.deep)).toContain('[too deep]');
    expect(redactText('x'.repeat(5000))).toHaveLength(4001);
  });

  it('keeps a "__proto__" key as plain data without touching any prototype', () => {
    const hostile = JSON.parse('{"__proto__": {"polluted": true, "token": "t0k"}, "note": "ok"}') as unknown;
    const result = redactValue(hostile) as Record<string, unknown>;
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
    expect(Object.hasOwn(result, '__proto__')).toBe(true);
    expect(JSON.stringify(result)).toContain('"__proto__":{"polluted":true,"token":"[redacted]"}');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
