// @vitest-environment jsdom
/// <reference lib="dom" />
/**
 * The Chronoscope console, driven like an admin would: the real modules in jsdom,
 * talking to the real backend (seeded with the demo week) through app.inject.
 */
import type { FastifyInstance } from 'fastify';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { Database } from '../src/db/database';
import { seedPlayers } from '../src/demo/players';
import { seedDemo } from '../src/demo/seed';
import { LogService } from '../src/logging/logService';

const TOKEN = 'demo-token';
// jsdom replaces the global URL, which node:fs refuses: use plain paths.
const ADMIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'admin');

class FakeEventSource {
  static last: FakeEventSource | undefined;
  readonly listeners = new Map<string, (event: { data: string }) => void>();
  onerror: (() => void) | null = null;
  closed = false;
  constructor(readonly url: string) {
    FakeEventSource.last = this;
  }
  addEventListener(type: string, listener: (event: { data: string }) => void) {
    this.listeners.set(type, listener);
  }
  close() {
    this.closed = true;
  }
  emit(type: string, data: unknown = {}) {
    this.listeners.get(type)?.({ data: JSON.stringify(data) });
  }
}

let app: FastifyInstance;
const requests: string[] = [];

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector(selector) as T;
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
/** Like a real keyboard: the event starts at the focused element (or body) and bubbles up. */
const press = (key: string, target: EventTarget = document.activeElement ?? document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
const text = (selector: string) => ($(selector)?.textContent ?? '').trim();
const until = (check: () => unknown) =>
  vi.waitFor(() => expect(check(), String(check)).toBeTruthy(), { timeout: 3000, interval: 10 });
const toasts = () => $$('#toasts .toast').map((t) => t.textContent ?? '');

beforeAll(async () => {
  const db = await Database.open(':memory:');
  ({ app } = await buildApp({ db, config: { corsOrigins: [], enableDebugRoutes: false, adminToken: TOKEN } }));
  seedDemo(new LogService(db));
  seedPlayers(db, new Date());

  const page = new DOMParser().parseFromString(readFileSync(join(ADMIN, 'index.html'), 'utf8'), 'text/html');
  document.body.replaceWith(document.importNode(page.body, true));
  history.replaceState(null, '', '/admin/');

  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    // Like a browser: focus leaves the dialog when it closes.
    if (this.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  Object.assign(window, { EventSource: FakeEventSource });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    requests.push(`${init.method ?? 'GET'} ${url}`);
    const res = await app.inject({
      method: (init.method ?? 'GET') as 'GET',
      url,
      headers: init.headers as Record<string, string>,
      payload: init.body as string | undefined,
    });
    return new Response(res.body, { status: res.statusCode, headers: { 'content-type': String(res.headers['content-type'] ?? '') } });
  });

  await import(/* @vite-ignore */ join(ADMIN, 'console.js'));
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await app.close();
});

describe('Chronoscope console', () => {

  it('asks for the admin token once, then loads the headline', async () => {
    await until(() => $<HTMLDialogElement>('#token-dialog').open);
    $<HTMLInputElement>('#token-input').value = TOKEN;
    $<HTMLFormElement>('#token-form').requestSubmit();

    await until(() => text('#headline').includes('open incidents'));
    expect($<HTMLDialogElement>('#token-dialog').open).toBe(false);
    expect(sessionStorage.getItem('chronoscope.token')).toBe(TOKEN);
    expect(text('#headline')).toMatch(/open incidents.*errors · last 7 days.*warnings.*spike/);
    expect(FakeEventSource.last?.url).toBe(`/logs/stream?token=${TOKEN}`);
    expect(toasts()).toEqual([]);
  });

  it('changes the time window, pauses live updates and shows the shortcuts', async () => {
    $$('.segmented button').find((b) => b.textContent === '24h')!.click();
    await until(() => text('#headline').includes('last 24h'));
    expect(requests.some((r) => r.includes('/logs/stats?hours=24'))).toBe(true);
    $$('.segmented button').find((b) => b.textContent === '7d')!.click();
    await until(() => text('#headline').includes('last 7 days'));

    const source = FakeEventSource.last!;
    source.emit('hello');
    expect($('#live-toggle').dataset.state).toBe('online');
    press('l');
    source.emit('entry', { entry: { id: 4, timestamp: new Date().toISOString(), level: 'info', component: 'frontend', message: 'while paused' } });
    expect(text('#live-toggle')).toContain('Paused · 1 new');
    press('l');
    await until(() => text('#live-toggle') === 'Live');

    source.onerror?.();
    expect(text('#live-toggle')).toBe('Reconnecting');
    source.emit('hello');
    expect(text('#live-toggle')).toBe('Live');

    press('?');
    expect($<HTMLDialogElement>('#help-dialog').open).toBe(true);
    $<HTMLDialogElement>('#help-dialog').close();
  });
});
