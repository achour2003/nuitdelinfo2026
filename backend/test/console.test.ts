// @vitest-environment jsdom
/// <reference lib="dom" />
/**
 * The Chronoscope console, driven like an admin would: the real console.js in jsdom,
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
  it('asks for the admin token once, then loads the incident picture', async () => {
    await until(() => $<HTMLDialogElement>('#token-dialog').open);
    $<HTMLInputElement>('#token-input').value = TOKEN;
    $<HTMLFormElement>('#token-form').requestSubmit();

    await until(() => $$('#list-body .issue').length > 0);
    expect($<HTMLDialogElement>('#token-dialog').open).toBe(false);
    expect(sessionStorage.getItem('chronoscope.token')).toBe(TOKEN);
    expect(text('#headline')).toMatch(/unresolved.*cheaters blocked/);
    expect($$('#ribbon .bucket').length).toBeGreaterThan(20);
    expect($$('#health button').length).toBeGreaterThanOrEqual(10);
    expect(FakeEventSource.last?.url).toBe(`/logs/stream?token=${TOKEN}`);
  });

  it('opens an issue: diagnosis, triage, hand-off ticket and session replay', async () => {
    const webgl = $$('#list-body .issue').find((b) => b.textContent?.includes('WebGL context lost'))!;
    webgl.click();
    await until(() => text('#detail-title').includes('WebGL context lost'));
    expect(text('#detail')).toContain('Amine'); // who to ping

    press('c'); // no clipboard: the ticket opens in a dialog
    await until(() => $<HTMLDialogElement>('#ticket-dialog').open);
    expect($<HTMLTextAreaElement>('#ticket-text').value).toContain('http://localhost:3000/admin/#issue=');
    $<HTMLDialogElement>('#ticket-dialog').close();

    Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => undefined) } });
    press('c');
    await until(() => toasts().some((t) => t.includes('Ticket copied')));

    press('a');
    await until(() => toasts().some((t) => t.includes('Marked acknowledged')));
    press('r');
    await until(() => toasts().some((t) => t.includes('Marked resolved')));
    press('r');
    await until(() => toasts().some((t) => t.includes('Marked open')));

    press('t');
    await until(() => text('#detail-title') === 'What happened in this session');
    expect($$('#detail .timeline li').length).toBeGreaterThan(3);
    $$('#detail button').find((b) => b.textContent === '← Back to issue')!.click();
    await until(() => text('#detail-title').includes('WebGL'));
  });

  it('moves through issues and the log with the keyboard and filters', async () => {
    press('j');
    press('j');
    press('k');
    expect(document.activeElement?.classList.contains('issue')).toBe(true);

    press('2');
    await until(() => $$('#list-body .log-row').length > 0);
    const level = $<HTMLSelectElement>('#level-filter');
    level.value = 'error';
    level.dispatchEvent(new Event('change'));
    await until(() => $$('#list-body .log-row .tag.level-warn').length === 0);

    // A backend error carries its request id: one click shows everything that request did.
    $$('#list-body .log-row button.link-button.mono').find((b) => b.textContent?.startsWith('req-'))!.click();
    await until(() => requests.some((r) => r.includes('requestId=')));
    await until(() => $$('#active-filters .chip-button').length > 0);
    for (const chip of $$('#active-filters .chip-button')) chip.click();
    await until(() => $$('#active-filters .chip-button').length === 0);

    press('/');
    expect(document.activeElement?.id).toBe('search');
    const search = $<HTMLInputElement>('#search');
    search.value = 'WebGL';
    search.dispatchEvent(new Event('input'));
    await until(() => requests.some((r) => r.includes('q=WebGL')));
    await until(() => $$('#list-body .log-row').every((row) => row.textContent?.includes('WebGL')));

    search.value = '';
    search.dispatchEvent(new Event('input'));
    level.value = '';
    level.dispatchEvent(new Event('change'));
    await until(() => $$('#list-body .log-row .tag.level-warn').length > 0);

    press('1', search); // shortcuts never fire while typing in a field
    expect($('#tab-log').getAttribute('aria-selected')).toBe('true');
    search.blur();
    press('1');
    await until(() => $$('#list-body .issue').length > 0);
  });

  it('reads the time ribbon and the health board', async () => {
    const ribbon = $('#ribbon');
    press('ArrowLeft', ribbon);
    press('ArrowRight', ribbon);
    press('Home', ribbon);
    press('End', ribbon);
    const spike = $('#ribbon .bucket.spike') ?? $('#ribbon .bucket');
    spike.click();
    await until(() => text('#active-filters').length > 0);
    expect(requests.at(-1)).toMatch(/\/logs\?.*since=.*until=/);
    press('Escape');
    await until(() => text('#active-filters') === '');

    $$('#health button')[0].click();
    await until(() => requests.some((r) => r.includes('component=frontend')));
    $$('#health button')[0].click();

    $$('.segmented button').find((b) => b.textContent === '24h')!.click();
    await until(() => requests.some((r) => r.includes('hours=24')));
    $$('.segmented button').find((b) => b.textContent === '7d')!.click();

    const status = $<HTMLSelectElement>('#status-filter');
    status.value = '';
    status.dispatchEvent(new Event('change'));
    await until(() => requests.some((r) => r.startsWith('GET /issues?') && !r.includes('status=')));
  });

  it("shows the referee's players and a cheater's moves", async () => {
    press('3');
    await until(() => $$('#list-body .player').length >= 10);
    expect(text('.referee-summary')).toMatch(/flagged.*blocked by the referee/);

    const trust = $<HTMLSelectElement>('#trust-filter');
    trust.value = 'blocked';
    trust.dispatchEvent(new Event('change'));
    await until(() => $$('#list-body .player').length === 1);

    $$('#list-body .player')[0].click();
    await until(() => text('#detail-title') === 'pl-c4ea7e');
    expect(text('#detail')).toContain('puzzle-without-discoveries');
    expect(text('#detail')).toContain('impossible-score');

    $$('#detail .timeline button.link-button')[0].click();
    await until(() => text('#detail-title') === 'What happened in this session');

    trust.value = '';
    trust.dispatchEvent(new Event('change'));
    await until(() => $$('#list-body .player').length >= 10);
  });

  it('streams new entries live, pauses, and reconnects', async () => {
    const source = FakeEventSource.last!;
    source.emit('hello');
    expect($('#live-toggle').dataset.state).toBe('online');

    source.emit('entry', {
      entry: { id: 1, timestamp: new Date().toISOString(), level: 'error', component: 'backend.db', message: 'database is locked', fingerprint: 'abcdefabcdef' },
      issue: { isNew: true },
    });
    await until(() => toasts().some((t) => t.includes('New issue · backend.db')));

    source.emit('entry', {
      entry: { id: 2, timestamp: new Date().toISOString(), level: 'warn', component: 'backend.anticheat', message: 'Refused move: era-skip', context: { playerId: 'pl-c4ea7e', verdict: 'rejected', detail: 'Jumped from e2006 to e2036.' } },
    });
    await until(() => toasts().some((t) => t.includes('Cheat refused · pl-c4ea7e')));
    $$('#toasts .toast').find((t) => t.textContent?.includes('Cheat refused'))!.click();
    await until(() => text('#detail-title') === 'pl-c4ea7e');

    press('2');
    await until(() => $$('#list-body .log-row').length > 0);
    source.emit('entry', { entry: { id: 3, timestamp: new Date().toISOString(), level: 'info', component: 'frontend', message: 'fresh info line' } });
    await until(() => $('#list-body .log-row.fresh')?.textContent?.includes('fresh info line'));

    press('l');
    source.emit('entry', { entry: { id: 4, timestamp: new Date().toISOString(), level: 'info', component: 'frontend', message: 'while paused' } });
    expect(text('#live-toggle')).toContain('Paused · 1 new');
    press('l');
    await until(() => text('#live-toggle') === 'Live');

    source.onerror?.();
    expect(text('#live-toggle')).toBe('Reconnecting');

    press('?');
    expect($<HTMLDialogElement>('#help-dialog').open).toBe(true);
  });
});
