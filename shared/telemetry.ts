/**
 * Browser telemetry client for the Museum of Time (défi D, frontend side).
 *
 *   import { createTelemetry } from '../../shared/telemetry';
 *   export const telemetry = createTelemetry({ endpoint: `${API}/logs/batch`, apiBase: API });
 *   telemetry.install(window);
 *   telemetry.breadcrumb('game', 'Entered 2016 room');
 *   const res = await telemetry.fetch(`${API}/progress/${id}`);   // tagged + traced
 *   try { … } catch (e) { telemetry.captureError('frontend.scene', e, { era }); }
 *
 * It never throws and never logs its own failures (no feedback loops).
 * No DOM types needed: everything it touches is passed in, so it is testable in Node.
 */
import {
  REQUEST_HEADER,
  SESSION_HEADER,
  type Breadcrumb,
  type ClientLogBatch,
  type LogComponent,
  type LogLevel,
} from './types';

type Entry = ClientLogBatch['entries'][number];
type Context = Record<string, unknown>;
type FetchLike = (input: string, init?: { method?: string; headers?: Record<string, string>; body?: string; keepalive?: boolean }) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null } }>;

interface ListenerTarget {
  addEventListener(type: string, listener: (event: never) => void, options?: boolean | { capture?: boolean }): void;
  removeEventListener(type: string, listener: (event: never) => void, options?: boolean | { capture?: boolean }): void;
}

export interface TelemetryOptions {
  /** Full URL of `POST /logs/batch`. */
  endpoint: string;
  /** Calls to URLs starting with this get session/request ids and API breadcrumbs. */
  apiBase?: string;
  fetch?: FetchLike;
  sendBeacon?: (url: string, body: string) => boolean;
  storage?: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  now?: () => Date;
  randomId?: () => string;
  flushIntervalMs?: number;
  maxBreadcrumbs?: number;
  maxQueue?: number;
  /** The same error within this window is sent once. */
  dedupeWindowMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface Telemetry {
  readonly sessionId: string;
  breadcrumb(type: Breadcrumb['type'], message: string, data?: Context): void;
  captureError(component: LogComponent, error: unknown, context?: Context): void;
  warn(component: LogComponent, message: string, context?: Context): void;
  info(component: LogComponent, message: string, context?: Context): void;
  /** Sends what is queued. `beacon` is for page unload. */
  flush(beacon?: boolean): Promise<void>;
  /** fetch() that tags API calls and records failures. */
  fetch: FetchLike;
  /** Hooks global errors, rejections, failed assets, clicks, navigation and unload. Returns an uninstall function. */
  install(target: ListenerTarget & { location?: { href: string } }): () => void;
  /** Entries waiting to be sent (for tests and debugging). */
  readonly pending: number;
}

const SESSION_KEY = 'mot.sessionId';

let fallbackCounter = 0;

/** Correlation ids, not secrets; crypto is in every supported browser, the counter only covers odd runtimes. */
function defaultRandomId(): string {
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoApi?.getRandomValues) {
    return Array.from(cryptoApi.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  fallbackCounter += 1;
  return `${Date.now().toString(36)}${fallbackCounter.toString(36)}`.slice(-12);
}

export function describeThrown(error: unknown): { message: string; context: Context } {
  if (error instanceof Error) {
    return { message: error.message || error.name, context: { error: { name: error.name, message: error.message, stack: error.stack } } };
  }
  if (typeof error === 'string') return { message: error, context: {} };
  try {
    return { message: JSON.stringify(error) ?? String(error), context: {} };
  } catch {
    return { message: String(error), context: {} };
  }
}

function elementLabel(target: unknown): string | undefined {
  const element = target as {
    closest?: (selector: string) => unknown;
  } | null;
  const hit = element?.closest?.('[data-telemetry],button,a,[role="button"],summary') as
    | { getAttribute(name: string): string | null; textContent: string | null; tagName: string }
    | null
    | undefined;
  if (!hit) return undefined;
  const label = hit.getAttribute('data-telemetry') ?? hit.getAttribute('aria-label') ?? hit.textContent ?? hit.tagName;
  return label.replace(/\s+/g, ' ').trim().slice(0, 60) || hit.tagName.toLowerCase();
}

export function createTelemetry(options: TelemetryOptions): Telemetry {
  const now = options.now ?? (() => new Date());
  const randomId = options.randomId ?? defaultRandomId;
  const doFetch = options.fetch ?? ((globalThis as { fetch?: FetchLike }).fetch as FetchLike);
  const maxBreadcrumbs = options.maxBreadcrumbs ?? 20;
  const maxQueue = options.maxQueue ?? 100;
  const dedupeMs = options.dedupeWindowMs ?? 10_000;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));

  const sessionId = (() => {
    const saved = options.storage?.getItem(SESSION_KEY);
    if (saved) return saved;
    const created = `sess-${randomId()}`;
    try {
      options.storage?.setItem(SESSION_KEY, created);
    } catch {
      // Private mode: the session lives as long as the page.
    }
    return created;
  })();

  const breadcrumbs: Breadcrumb[] = [];
  let queue: Entry[] = [];
  const recent = new Map<string, number>();
  let timer: unknown;
  let sending = false;

  function breadcrumb(type: Breadcrumb['type'], message: string, data?: Context) {
    breadcrumbs.push({ at: now().toISOString(), type, message: message.slice(0, 200), ...(data ? { data } : {}) });
    if (breadcrumbs.length > maxBreadcrumbs) breadcrumbs.shift();
  }

  function schedule(immediate: boolean) {
    if (immediate) {
      void flush();
      return;
    }
    if (timer === undefined) {
      timer = setTimer(() => {
        timer = undefined;
        void flush();
      }, options.flushIntervalMs ?? 5000);
    }
  }

  function push(level: LogLevel, component: LogComponent, message: string, context?: Context) {
    const key = `${level}|${component}|${message}`;
    const time = now().getTime();
    const last = recent.get(key);
    if (last !== undefined && time - last < dedupeMs) return;
    recent.set(key, time);
    if (recent.size > 200) recent.delete(recent.keys().next().value as string);

    queue.push({
      level,
      component,
      message: message.slice(0, 2000) || '(empty message)',
      clientTime: new Date(time).toISOString(),
      ...(context && Object.keys(context).length ? { context } : {}),
      ...(level !== 'info' ? { breadcrumbs: [...breadcrumbs] } : {}),
    });
    if (queue.length > maxQueue) queue = queue.slice(-maxQueue);
    schedule(level === 'error');
  }

  async function flush(beacon = false) {
    if (timer !== undefined) {
      clearTimer(timer);
      timer = undefined;
    }
    if (queue.length === 0 || (sending && !beacon)) return;
    const batch = queue.splice(0, 25);
    const body = JSON.stringify({ sessionId, entries: batch } satisfies ClientLogBatch);

    if (beacon && options.sendBeacon) {
      if (!options.sendBeacon(options.endpoint, body)) queue.unshift(...batch);
      return;
    }
    sending = true;
    try {
      const response = await doFetch(options.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        keepalive: true,
      });
      // 4xx means the batch itself is bad: drop it. 5xx/429: retry later.
      if (!response.ok && (response.status >= 500 || response.status === 429)) queue.unshift(...batch);
    } catch {
      queue.unshift(...batch);
    } finally {
      sending = false;
      if (queue.length > maxQueue) queue = queue.slice(0, maxQueue);
    }
    // Errors that arrived while sending go out now; the rest waits for the timer.
    if (queue.length) schedule(queue.some((entry) => entry.level === 'error'));
  }

  const trackedFetch: FetchLike = async (input, init = {}) => {
    const isApi = options.apiBase !== undefined && input.startsWith(options.apiBase);
    if (!isApi) return doFetch(input, init);

    const requestId = `req-${randomId()}`;
    const method = (init.method ?? 'GET').toUpperCase();
    const path = input.slice(options.apiBase!.length) || '/';
    const started = now().getTime();
    const headers = { ...init.headers, [SESSION_HEADER]: sessionId, [REQUEST_HEADER]: requestId };
    try {
      const response = await doFetch(input, { ...init, headers });
      const ms = now().getTime() - started;
      breadcrumb('api', `${method} ${path} → ${response.status}`, { requestId, ms });
      if (response.status >= 500) {
        push('error', 'frontend', `API ${method} ${path} failed with ${response.status}`, {
          requestId: response.headers.get(REQUEST_HEADER) ?? requestId,
          status: response.status,
          ms,
        });
      }
      return response;
    } catch (error) {
      breadcrumb('api', `${method} ${path} → network error`, { requestId });
      push('error', 'frontend', `${describeThrown(error).message} (${method} ${path})`, { requestId, url: input });
      throw error;
    }
  };

  function install(target: ListenerTarget & { location?: { href: string } }) {
    const onError = (event: { error?: unknown; message?: string; filename?: string; lineno?: number; colno?: number; target?: unknown }) => {
      // Asset failures (img, script, link) fire 'error' on the element, not on window.
      const element = event.target as { tagName?: string; src?: string; href?: string } | undefined;
      if (element && element !== target && element.tagName) {
        push('warn', 'frontend', `Failed to load ${element.tagName.toLowerCase()} ${element.src ?? element.href ?? ''}`.trim(), {
          url: element.src ?? element.href,
        });
        return;
      }
      const { message, context } = describeThrown(event.error ?? event.message ?? 'Unknown error');
      push('error', 'frontend', message, { ...context, source: event.filename, line: event.lineno, column: event.colno });
    };
    const onRejection = (event: { reason?: unknown }) => {
      const { message, context } = describeThrown(event.reason);
      push('error', 'frontend', `Unhandled promise rejection: ${message}`, context);
    };
    const onClick = (event: { target?: unknown }) => {
      const label = elementLabel(event.target);
      if (label) breadcrumb('click', label);
    };
    const onNavigate = () => breadcrumb('navigation', target.location?.href ?? 'navigation');
    const onHide = () => void flush(true);

    const listeners: Array<[string, (event: never) => void, boolean]> = [
      ['error', onError as (event: never) => void, true],
      ['unhandledrejection', onRejection as (event: never) => void, false],
      ['click', onClick as (event: never) => void, true],
      ['popstate', onNavigate, false],
      ['hashchange', onNavigate, false],
      ['pagehide', onHide, false],
    ];
    for (const [type, listener, capture] of listeners) target.addEventListener(type, listener, capture);
    breadcrumb('navigation', target.location?.href ?? 'page loaded');
    return () => {
      for (const [type, listener, capture] of listeners) target.removeEventListener(type, listener, capture);
    };
  }

  return {
    sessionId,
    breadcrumb,
    captureError(component, error, context) {
      const described = describeThrown(error);
      push('error', component, described.message, { ...described.context, ...context });
    },
    warn: (component, message, context) => push('warn', component, message, context),
    info: (component, message, context) => push('info', component, message, context),
    flush,
    fetch: trackedFetch,
    install,
    get pending() {
      return queue.length;
    },
  };
}
