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

  it('reads the time ribbon and the health board', async () => {
    expect($$('#ribbon .bucket').length).toBeGreaterThan(20);
    expect($$('#health button').length).toBeGreaterThanOrEqual(10);
    const ribbon = $('#ribbon');
    press('ArrowLeft', ribbon);
    press('ArrowRight', ribbon);
    press('Home', ribbon);
    press('End', ribbon);
    const spike = $('#ribbon .bucket.spike') ?? $('#ribbon .bucket');
    spike.click();
    await until(() => text('#active-filters').length > 0);
    // A debounced refresh may land in between: look for the slice request, not the last one.
    expect(requests.slice(-5).some((r) => /\/logs\?.*since=.*until=/.test(r))).toBe(true);
    expect($('#tab-log').getAttribute('aria-selected')).toBe('true');
    press('Escape');
    await until(() => text('#active-filters') === '');

    $$('#health button')[0].click();
    await until(() => requests.some((r) => r.includes('component=frontend')));
    await until(() => text('#active-filters') === 'frontend');
    $$('#health button')[0].click();
    await until(() => text('#active-filters') === '');
  });

  it('filters the log, follows a request and replays a session', async () => {
    $('#tab-log').click();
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

    $$('#list-body .log-row button.link-button.mono').find((b) => b.textContent?.startsWith('▶'))!.click();
    await until(() => text('#detail-title') === 'What happened in this session');
    expect($$('#detail .timeline li').length).toBeGreaterThan(1);

    search.value = '';
    search.dispatchEvent(new Event('input'));
    level.value = '';
    level.dispatchEvent(new Event('change'));
    await until(() => $$('#list-body .log-row .tag.level-warn').length > 0);

    const source = FakeEventSource.last!;
    source.emit('entry', { entry: { id: 3, timestamp: new Date().toISOString(), level: 'info', component: 'frontend', message: 'fresh info line' } });
    await until(() => $('#list-body .log-row.fresh')?.textContent?.includes('fresh info line'));
  });

  it('opens an incident: diagnosis, triage, hand-off ticket and session replay', async () => {
    press('1');
    await until(() => $$('#list-body .incident').length > 0);
    press('j');
    press('j');
    press('k');
    expect(document.activeElement?.classList.contains('incident')).toBe(true);

    const webgl = $$('#list-body .incident').find((b) => b.textContent?.includes('WebGL context lost'))!;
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
    $$('#detail button').find((b) => b.textContent === '← Back to incident')!.click();
    await until(() => text('#detail-title').includes('WebGL'));

    $$('#detail button').find((b) => b.textContent === 'All occurrences')!.click();
    await until(() => $('#tab-log').getAttribute('aria-selected') === 'true');
    await until(() => text('#active-filters').startsWith('incident '));
    press('1');
    await until(() => $$('#list-body .incident').length > 0);

    const status = $<HTMLSelectElement>('#status-filter');
    status.value = '';
    status.dispatchEvent(new Event('change'));
    await until(() => requests.some((r) => r.startsWith('GET /issues?') && !r.includes('status=')));

    FakeEventSource.last!.emit('entry', {
      entry: { id: 1, timestamp: new Date().toISOString(), level: 'error', component: 'backend.db', message: 'database is locked', fingerprint: 'abcdefabcdef' },
      issue: { isNew: true },
    });
    await until(() => toasts().some((t) => t.includes('New incident · backend.db')));
  });

  it('leaves out the blocks an incident does not have, without stray text', async () => {
    press('1');
    await until(() => $$('#list-body .incident').some((b) => b.textContent?.includes('Slow request')));
    $$('#list-body .incident').find((b) => b.textContent?.includes('Slow request'))!.click();
    await until(() => text('#detail-title').includes('Slow request'));
    // No breadcrumbs and no stack for a slow request: those blocks are skipped, not printed as "null".
    expect(text('#detail')).not.toContain('Stack trace');
    const strayText = [...$('#detail').childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    expect(strayText.map((node) => node.textContent)).toEqual([]);
  });

  it("shows the referee's players and a cheater's moves", async () => {
    expect(text('#headline')).toContain('cheaters blocked');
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

    $$('#detail .timeline button.link-button').find((b) => b.textContent?.startsWith('▶'))!.click();
    await until(() => text('#detail-title') === 'What happened in this session');

    trust.value = '';
    trust.dispatchEvent(new Event('change'));
    await until(() => $$('#list-body .player').length >= 10);

    FakeEventSource.last!.emit('entry', {
      entry: { id: 2, timestamp: new Date().toISOString(), level: 'warn', component: 'backend.anticheat', message: 'Refused move: era-skip', context: { playerId: 'pl-c4ea7e', verdict: 'rejected', detail: 'Jumped from e2006 to e2036.' } },
    });
    await until(() => toasts().some((t) => t.includes('Cheat refused · pl-c4ea7e')));
    $$('#toasts .toast').find((t) => t.textContent?.includes('Cheat refused'))!.click();
    await until(() => text('#detail-title') === 'pl-c4ea7e');
  });
});

/** The shell's contract with the views (#20 parts 7 to 9), driven by a stand-in view. */
describe('Chronoscope shell API', () => {
  /** What the tests use of the plain-JS modules (they have no type declarations). */
  interface Shell {
    register(feature: object): void;
    renderFilters(): void;
    renderHeadline(): void;
  }
  interface Core {
    api(path: string): Promise<unknown>;
    ago(iso: string): string;
    plural(n: number, word: string): string;
    short(text: string, max?: number): string;
    h(tag: string, props?: Record<string, unknown>, ...children: unknown[]): HTMLElement;
    tag(text: string, cls?: string): HTMLElement;
    fact(label: string, value: string, small?: string): HTMLElement;
    withKey(label: string, key: string): unknown[];
    toast(title: string, text: string, tone?: string, onClick?: () => void): void;
  }
  let shell: Shell;
  let core: Core;
  const calls: string[] = [];
  let showChip = true;

  beforeAll(async () => {
    // Same modules as the running console, so this view joins the live page.
    shell = await import(/* @vite-ignore */ join(ADMIN, 'js', 'shell.js'));
    core = await import(/* @vite-ignore */ join(ADMIN, 'js', 'core.js'));
    // Added next to whatever views the page already has, never in place of them.
    const main = $('main');
    if (!$('[role="tablist"]')) main.insertAdjacentHTML('beforeend', '<div role="tablist"></div>');
    $('[role="tablist"]').insertAdjacentHTML(
      'beforeend',
      '<button role="tab" id="tab-probe" data-view="probe" aria-selected="false">Probe</button>' +
        '<button role="tab" id="tab-broken" data-view="broken" aria-selected="false">Broken</button>',
    );
    main.insertAdjacentHTML('beforeend', '<div id="probe-filters" hidden></div>');
    if (!$('#active-filters')) main.insertAdjacentHTML('beforeend', '<div id="active-filters"></div>');
    if (!$('#list-body')) main.insertAdjacentHTML('beforeend', '<div id="list-body"></div>');
    shell.register({
      view: 'probe',
      filters: '#probe-filters',
      load: async () => {
        calls.push('load');
        $('#list-body').replaceChildren(core.h('button', { class: 'item' }, 'first'), core.h('button', { class: 'item' }, 'second'));
      },
      update: async () => void calls.push('update'),
      leave: () => calls.push('leave'),
      refresh: async () => void calls.push('refresh'),
      render: () => calls.push('render'),
      metrics: (metric: (value: number, label: string, tone?: string) => HTMLElement) => [metric(3, 'probes', 'alert')],
      chips: (chip: (label: string, clear: () => void) => HTMLElement) =>
        showChip ? [chip('component: probe', () => ((showChip = false), shell.renderFilters()))] : [],
      keys: { x: () => calls.push('x') },
      onEntry: (event: { entry: { level: string } }) => calls.push(`entry:${event.entry.level}`),
    });
    shell.register({ view: 'broken', load: async () => Promise.reject(new Error('view exploded')) });
  });

  /** The number key of a tab, as the shell maps them: its position among the tabs. */
  const keyOf = (id: string) => String($$('[role="tab"]').findIndex((tab) => tab.id === id) + 1);

  it('switches views by number key, with their filters, chips and headline metrics', async () => {
    press(keyOf('tab-probe'), document.body);
    await until(() => calls.includes('load'));
    for (const tab of $$('[role="tab"]')) expect(tab.getAttribute('aria-selected'), tab.id).toBe(String(tab.id === 'tab-probe'));
    expect($('#list-body').getAttribute('aria-labelledby')).toBe('tab-probe');
    expect($('#probe-filters').hidden).toBe(false);
    await until(() => text('#active-filters').includes('component: probe'));

    $<HTMLButtonElement>('#active-filters button[aria-label="Remove filter component: probe"]').click();
    expect(text('#active-filters')).not.toContain('component: probe');

    shell.renderHeadline();
    expect(text('#headline')).toContain('probes');
  });

  it('moves through the list and runs view shortcuts, but not while typing', () => {
    press('j', document.body);
    expect(document.activeElement?.textContent).toBe('first');
    press('j');
    press('j');
    expect(document.activeElement?.textContent).toBe('second');
    press('k');
    expect(document.activeElement?.textContent).toBe('first');
    press('x', document.body);
    expect(calls).toContain('x');

    const input = $<HTMLInputElement>('#token-input');
    calls.length = 0;
    press('x', input);
    expect(calls).not.toContain('x');
  });

  it('hands live entries to the views, then catches up the counts', async () => {
    calls.length = 0;
    FakeEventSource.last!.emit('entry', { entry: { id: 9, timestamp: new Date().toISOString(), level: 'error', component: 'backend.db', message: 'live' } });
    expect(calls).toContain('entry:error');
    await until(() => calls.includes('refresh') && calls.includes('update'));
  });

  it('tells the admin when a view or the stats cannot load', async () => {
    press(keyOf('tab-broken'), document.body);
    expect(calls).toContain('leave');
    await until(() => toasts().some((t) => t.includes('view exploded')));

    vi.stubGlobal('fetch', async () => new Response('down', { status: 503, statusText: 'Service Unavailable' }));
    $$('.segmented button').find((b) => b.textContent === '1h')!.click();
    await until(() => toasts().some((t) => t.includes('503 Service Unavailable on /logs/stats')));
  });

  it('keeps asking for the token: Esc does not close the prompt', async () => {
    const dialog = $<HTMLDialogElement>('#token-dialog');
    vi.stubGlobal('fetch', async () => new Response('', { status: 401 }));
    const pending = core.api('/issues');
    await until(() => dialog.open);
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    // An empty token is not accepted.
    $<HTMLInputElement>('#token-input').value = '  ';
    $<HTMLFormElement>('#token-form').requestSubmit();
    expect(dialog.open).toBe(true);
    vi.stubGlobal('fetch', async () => new Response('plain', { status: 200, headers: { 'content-type': 'text/plain' } }));
    $<HTMLInputElement>('#token-input').value = 'new-token';
    $<HTMLFormElement>('#token-form').requestSubmit();
    await expect(pending).resolves.toBe('plain');
    expect(FakeEventSource.last?.url).toBe('/logs/stream?token=new-token');
  });

  it('formats and builds what the views show', () => {
    const now = Date.now();
    const at = (seconds: number) => new Date(now - seconds * 1000).toISOString();
    expect(core.ago(at(10))).toBe('just now');
    expect(core.ago(at(5 * 60))).toBe('5 minutes ago');
    expect(core.ago(at(2 * 3600))).toBe('2 hours ago');
    expect(core.ago(at(3 * 86400))).toBe('3 days ago');
    expect(core.plural(1, 'spike')).toBe('1 spike');
    expect(core.plural(2, 'spike')).toBe('2 spikes');
    expect(core.short('a'.repeat(100), 10)).toBe(`${'a'.repeat(9)}…`);
    expect(core.short('short')).toBe('short');

    const el = core.h('p', { dataset: { id: '7' }, style: { color: 'red' }, hidden: true, title: null }, 'a', [null, ['b']], 1);
    expect(el.outerHTML).toBe('<p data-id="7" style="color: red;" hidden="">ab1</p>');
    expect(core.tag('error', 'error').className).toBe('tag error');
    expect(core.fact('Owner', 'Achour', 'who to ping').textContent).toBe('OwnerAchourwho to ping');
    expect(core.h('div', {}, ...core.withKey('Resolve', 'r')).innerHTML).toBe('Resolve <kbd aria-hidden="true">r</kbd>');
  });

  it('makes clickable toasts and keeps only the last four', () => {
    const clicked = vi.fn();
    core.toast('New incident', 'backend.db', 'error', clicked);
    $$('#toasts button.toast').at(-1)!.click();
    expect(clicked).toHaveBeenCalledOnce();
    for (let i = 0; i < 6; i += 1) core.toast(`t${i}`, '');
    expect($$('#toasts .toast')).toHaveLength(4);
  });
});

