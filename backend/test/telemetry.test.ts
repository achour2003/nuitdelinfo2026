import { describe, expect, it, vi } from 'vitest';
import { createTelemetry, describeThrown, type TelemetryOptions } from '../../shared/telemetry';
import type { ClientLogBatch } from '../../shared/types';

type Handler = (event: never) => void;

function fakeWindow() {
  const handlers = new Map<string, Handler>();
  return {
    location: { href: 'http://localhost:5173/#/era/2006' },
    addEventListener: vi.fn((type: string, handler: Handler) => handlers.set(type, handler)),
    removeEventListener: vi.fn((type: string) => handlers.delete(type)),
    fire(type: string, event: unknown) {
      handlers.get(type)?.(event as never);
    },
    handlers,
  };
}

function response(status: number, requestId?: string) {
  return { ok: status < 400, status, headers: { get: (name: string) => (name === 'x-request-id' ? (requestId ?? null) : null) } };
}

function setup(overrides: Partial<TelemetryOptions> = {}) {
  let clock = Date.parse('2026-12-03T15:47:00Z');
  let ids = 0;
  const sent: ClientLogBatch[] = [];
  const fetch = vi.fn(async (url: string, init?: { body?: string; headers?: Record<string, string> }) => {
    if (url.endsWith('/logs/batch')) sent.push(JSON.parse(init!.body!));
    return response(202);
  });
  const timers: Array<() => void> = [];
  const telemetry = createTelemetry({
    endpoint: 'http://api/logs/batch',
    apiBase: 'http://api',
    fetch,
    now: () => new Date(clock),
    randomId: () => `id${String(++ids).padStart(6, '0')}`,
    setTimer: (fn) => timers.push(fn),
    clearTimer: () => undefined,
    ...overrides,
  });
  return {
    telemetry,
    sent,
    fetch,
    timers,
    tick: (ms: number) => (clock += ms),
    settle: () => new Promise((resolve) => setTimeout(resolve, 0)),
  };
}

describe('session id', () => {
  it('is created once and reused from storage', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const first = setup({ storage }).telemetry.sessionId;
    expect(first).toBe('sess-id000001');
    expect(setup({ storage }).telemetry.sessionId).toBe(first);
  });

  it('survives storage that throws', () => {
    const storage = { getItem: () => null, setItem: () => { throw new Error('private mode'); } };
    expect(setup({ storage }).telemetry.sessionId).toMatch(/^sess-/);
  });
});

describe('capturing', () => {
  it('sends errors right away with the breadcrumbs that led to them', async () => {
    const { telemetry, sent, settle } = setup();
    telemetry.breadcrumb('game', 'Entered 2016 room', { era: '2016' });
    telemetry.breadcrumb('click', 'Time jump');
    telemetry.captureError('frontend.scene', new Error('WebGL context lost'), { era: '2016' });
    await settle();

    expect(sent).toHaveLength(1);
    const [entry] = sent[0].entries;
    expect(sent[0].sessionId).toBe(telemetry.sessionId);
    expect(entry).toMatchObject({
      level: 'error',
      component: 'frontend.scene',
      message: 'WebGL context lost',
      clientTime: '2026-12-03T15:47:00.000Z',
      context: { era: '2016', error: { name: 'Error' } },
    });
    expect(entry.breadcrumbs?.map((b) => b.message)).toEqual(['Entered 2016 room', 'Time jump']);
  });

  it('batches info and warnings on a timer, without breadcrumbs on info', async () => {
    const { telemetry, sent, timers, settle } = setup();
    telemetry.info('frontend.companion', 'Companion muted');
    telemetry.warn('frontend.minigame', 'Frame rate low', { fps: 18 });
    expect(sent).toHaveLength(0);
    expect(telemetry.pending).toBe(2);
    timers[0]();
    await settle();
    expect(sent[0].entries).toHaveLength(2);
    expect(sent[0].entries[0].breadcrumbs).toBeUndefined();
    expect(sent[0].entries[1].breadcrumbs).toEqual([]);
  });

  it('drops repeats inside the dedupe window', async () => {
    const { telemetry, tick, settle, sent } = setup();
    telemetry.warn('frontend', 'same');
    telemetry.warn('frontend', 'same');
    tick(11_000);
    telemetry.warn('frontend', 'same');
    await telemetry.flush();
    await settle();
    expect(sent.flatMap((b) => b.entries)).toHaveLength(2);
  });

  it('keeps only the latest breadcrumbs and caps the queue', () => {
    const { telemetry } = setup({ maxBreadcrumbs: 2, maxQueue: 3, dedupeWindowMs: 0 });
    for (let i = 0; i < 5; i++) telemetry.info('frontend', `m${i}`);
    expect(telemetry.pending).toBe(3);
  });

  it('describes anything thrown', () => {
    expect(describeThrown('plain').message).toBe('plain');
    expect(describeThrown({ code: 7 }).message).toBe('{"code":7}');
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(describeThrown(circular).message).toBe('[object Object]');
    expect(describeThrown(new TypeError('')).message).toBe('TypeError');
  });
});

describe('delivery', () => {
  it('requeues on network failure or 5xx and drops on 4xx', async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(response(503)).mockResolvedValueOnce(response(400));
    const { telemetry, settle } = setup({ fetch });
    telemetry.warn('frontend', 'x');
    await telemetry.flush();
    expect(telemetry.pending).toBe(1);
    await telemetry.flush();
    expect(telemetry.pending).toBe(1);
    await telemetry.flush();
    await settle();
    expect(telemetry.pending).toBe(0);
  });

  it('uses sendBeacon on page hide and keeps entries if it refuses', () => {
    const sendBeacon = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { telemetry } = setup({ sendBeacon });
    const win = fakeWindow();
    telemetry.install(win);
    telemetry.warn('frontend', 'leaving');
    win.fire('pagehide', {});
    expect(telemetry.pending).toBe(1);
    win.fire('pagehide', {});
    expect(telemetry.pending).toBe(0);
    expect(JSON.parse(sendBeacon.mock.calls[1][1]).entries[0].message).toBe('leaving');
  });

  it('does nothing when the queue is empty', async () => {
    const { telemetry, fetch } = setup();
    await telemetry.flush();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('tracked fetch', () => {
  it('tags API calls with session and request ids and records a breadcrumb', async () => {
    const { telemetry, fetch } = setup();
    await telemetry.fetch('http://api/progress/p1', { method: 'post' });
    const [, init] = fetch.mock.calls[0];
    expect(init!.headers).toMatchObject({ 'x-session-id': telemetry.sessionId, 'x-request-id': 'req-id000002' });

    telemetry.captureError('frontend', new Error('after'));
    await new Promise((r) => setTimeout(r, 0));
    const batch = JSON.parse(fetch.mock.calls[1][1]!.body!) as ClientLogBatch;
    expect(batch.entries[0].breadcrumbs?.[0]).toMatchObject({ type: 'api', message: 'POST /progress/p1 → 202' });
  });

  it('logs 5xx with the server request id and network errors', async () => {
    const fetch = vi.fn(async (url: string, _init?: { body?: string }) => {
      if (url.includes('boom')) return response(500, 'req-server1');
      if (url.includes('down')) throw new TypeError('Failed to fetch');
      return response(202);
    });
    const { telemetry, settle } = setup({ fetch });
    await telemetry.fetch('http://api/boom');
    await expect(telemetry.fetch('http://api/down')).rejects.toThrow('Failed to fetch');
    await settle();
    const entries = fetch.mock.calls
      .filter(([url]) => url.endsWith('/logs/batch'))
      .flatMap(([, init]) => (JSON.parse(init!.body!) as ClientLogBatch).entries);
    expect(entries.map((e) => e.message)).toEqual(['API GET /boom failed with 500', 'Failed to fetch (GET /down)']);
    expect(entries[0].context).toMatchObject({ requestId: 'req-server1', status: 500 });
  });

  it('leaves non-API calls untouched', async () => {
    const { telemetry, fetch } = setup();
    await telemetry.fetch('https://cdn.example/model.glb');
    expect(fetch.mock.calls[0][1]).toEqual({});
  });
});

describe('install', () => {
  it('captures runtime errors, rejections and failed assets', async () => {
    const { telemetry, sent, settle } = setup({ dedupeWindowMs: 0 });
    const win = fakeWindow();
    telemetry.install(win);

    win.fire('error', { target: win, error: new RangeError('bad era'), filename: 'room.ts', lineno: 3, colno: 9 });
    win.fire('error', { target: win, message: 'Script error.' });
    win.fire('unhandledrejection', { reason: new Error('save failed') });
    win.fire('error', { target: { tagName: 'IMG', src: '/textures/2016/wall.png' } });
    await settle();
    // Errors raised while the first batch was in flight are sent without waiting for the timer.
    await vi.waitFor(() => expect(sent.flatMap((b) => b.entries)).toHaveLength(4));

    const messages = sent.flatMap((b) => b.entries).map((e) => `${e.level}:${e.message}`);
    expect(messages).toEqual([
      'error:bad era',
      'error:Script error.',
      'error:Unhandled promise rejection: save failed',
      'warn:Failed to load img /textures/2016/wall.png',
    ]);
  });

  it('records clicks and navigation, then uninstalls cleanly', () => {
    const { telemetry } = setup();
    const win = fakeWindow();
    const uninstall = telemetry.install(win);
    const button = (attrs: Record<string, string | null>, text: string | null) => ({
      closest: () => ({ getAttribute: (n: string) => attrs[n] ?? null, textContent: text, tagName: 'BUTTON' }),
    });
    win.fire('click', { target: button({ 'data-telemetry': 'Repair coil' }, 'x') });
    win.fire('click', { target: button({ 'aria-label': 'Mute companion' }, null) });
    win.fire('click', { target: button({}, '   ') });
    win.fire('click', { target: { closest: () => null } });
    win.fire('hashchange', {});
    telemetry.captureError('frontend', 'x');
    expect(win.handlers.size).toBe(6);
    uninstall();
    expect(win.handlers.size).toBe(0);
  });
});

describe('default ids', () => {
  it('draws session ids from crypto, and still works without it', () => {
    const fromCrypto = setup({ randomId: undefined }).telemetry.sessionId;
    expect(fromCrypto).toMatch(/^sess-[0-9a-f]{12}$/);

    vi.stubGlobal('crypto', undefined);
    try {
      const first = setup({ randomId: undefined }).telemetry.sessionId;
      const second = setup({ randomId: undefined }).telemetry.sessionId;
      expect(first).toMatch(/^sess-[0-9a-z]{1,12}$/);
      expect(first).not.toBe(second);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
