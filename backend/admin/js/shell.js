// Chronoscope shell: what every view shares. Headline, filter chips, tabs, live stream,
// keyboard. The ribbon, the health board and each view plug in with register().
import { $, api, BASE, h, onToken, query, state, toast, TOKEN_KEY } from './core.js';

/**
 * A feature module: `view` names its tab (with `load`, `update`, `leave`, `filters`),
 * and any feature may add `refresh` (data for the headline), `render` (after new stats), `metrics`, `chips`, `keys`,
 * `onEntry` (live events) and `hash` (deep links like #incident=…).
 */
const features = [];
export const register = (feature) => features.push(feature);
export const viewOf = (name) => features.find((f) => f.view === name);

// ---------- Loading ----------

async function refreshAll(full) {
  const [stats] = await Promise.all([api(`/logs/stats?${query({ hours: state.hours })}`), ...features.map((f) => f.refresh?.())]);
  state.stats = stats;
  renderHeadline();
  for (const feature of features) feature.render?.();
  const view = viewOf(state.view);
  await (full ? view?.load() : view?.update?.());
  renderFilters();
}

export async function loadAll() {
  try {
    await refreshAll(true);
  } catch (error) {
    toast('Could not load data', error.message);
  }
}

let refreshTimer;
/** After a live warning or error: counts and lists catch up, debounced. */
export function refreshSoon() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => refreshAll(false).catch(() => setLiveState(false)), 1200);
}

export function reloadView() {
  return Promise.resolve(viewOf(state.view)?.load())
    .then(renderFilters)
    .catch((error) => toast('Could not load data', error.message));
}

// ---------- Headline ----------

export function renderHeadline() {
  if (!state.stats) return;
  const { buckets, spikes, openIssues } = state.stats;
  const errors = buckets.reduce((sum, b) => sum + b.error, 0);
  const warnings = buckets.reduce((sum, b) => sum + b.warn, 0);
  const windowLabel = state.hours === 1 ? 'last hour' : state.hours === 24 ? 'last 24h' : 'last 7 days';
  const metric = (value, label, tone = '') => h('div', { class: `metric ${tone}` }, h('strong', {}, value), h('span', {}, label));
  $('#headline').replaceChildren(
    metric(openIssues, 'open incidents', openIssues ? 'alert' : 'calm'),
    metric(errors, `errors · ${windowLabel}`, errors ? 'alert' : 'calm'),
    metric(warnings, 'warnings'),
    metric(spikes.length, spikes.length === 1 ? 'spike' : 'spikes', spikes.length ? 'alert' : ''),
    ...features.flatMap((f) => f.metrics?.(metric) ?? []),
  );
}

// ---------- Filters ----------

export function renderFilters() {
  const chip = (label, clear) => h('button', { type: 'button', class: 'chip-button', 'aria-label': `Remove filter ${label}`, onclick: clear }, label);
  $('#active-filters')?.replaceChildren(...features.flatMap((f) => f.chips?.(chip) ?? []));
}

// ---------- Views ----------

export function setView(name) {
  const previous = viewOf(state.view);
  const next = viewOf(name);
  if (!next) return;
  if (previous !== next) previous?.leave?.();
  state.view = name;
  state.cursor = -1; // a new list starts at its top
  for (const tab of document.querySelectorAll('[role="tab"]')) tab.setAttribute('aria-selected', String(tab.dataset.view === name));
  $('#list-body').setAttribute('aria-labelledby', `tab-${name}`);
  for (const feature of features) if (feature.filters) $(feature.filters).hidden = feature !== next;
  for (const feature of features) feature.render?.();
  void reloadView(); // reports its own failure in a toast
}

// ---------- Live stream ----------

let stream;

function setLiveState(online) {
  const button = $('#live-toggle');
  button.dataset.state = online ? 'online' : 'offline';
  const label = !state.live ? (state.missed ? `Paused · ${state.missed} new` : 'Paused') : online ? 'Live' : 'Reconnecting';
  $('.live-label', button).textContent = label;
  button.setAttribute('aria-pressed', String(state.live));
}

function connectStream() {
  stream?.close();
  const token = sessionStorage.getItem(TOKEN_KEY);
  stream = new EventSource(`${BASE}/logs/stream${token ? `?${query({ token })}` : ''}`);
  stream.addEventListener('hello', () => setLiveState(true));
  stream.addEventListener('entry', (event) => onEntry(JSON.parse(event.data)));
  stream.onerror = () => setLiveState(false);
}

function onEntry(event) {
  if (!state.live) {
    state.missed += 1;
    setLiveState(true);
    return;
  }
  for (const feature of features) feature.onEntry?.(event);
  if (event.entry.level !== 'info') refreshSoon();
}

function toggleLive() {
  state.live = !state.live;
  if (state.live && state.missed) {
    state.missed = 0;
    void loadAll(); // reports its own failure in a toast
  }
  setLiveState($('#live-toggle').dataset.state !== 'offline');
}

// ---------- Keyboard ----------

function moveCursor(delta) {
  const items = [...document.querySelectorAll('#list-body .item')];
  if (!items.length) return;
  state.cursor = Math.min(items.length - 1, Math.max(0, state.cursor + delta));
  items[state.cursor].focus();
}

function onKey(event) {
  if (event.target.closest('input, textarea, select, dialog') || event.metaKey || event.ctrlKey || event.altKey) return;
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const actions = {
    j: () => moveCursor(1),
    k: () => moveCursor(-1),
    l: toggleLive,
    '?': () => $('#help-dialog').showModal(),
    ...Object.fromEntries(tabs.map((tab, index) => [String(index + 1), () => setView(tab.dataset.view)])),
    ...Object.assign({}, ...features.map((f) => f.keys ?? {})),
  };
  const action = actions[event.key];
  if (action) {
    event.preventDefault();
    action();
  }
}

// ---------- Wiring ----------

function wire() {
  for (const button of document.querySelectorAll('.segmented button')) {
    button.addEventListener('click', () => {
      state.hours = Number(button.dataset.hours);
      state.range = null;
      for (const b of document.querySelectorAll('.segmented button')) b.setAttribute('aria-pressed', String(b === button));
      void loadAll(); // reports its own failure in a toast
    });
  }
  for (const tab of document.querySelectorAll('[role="tab"]')) tab.addEventListener('click', () => setView(tab.dataset.view));
  $('#live-toggle').addEventListener('click', toggleLive);
  $('#help-button').addEventListener('click', () => $('#help-dialog').showModal());
  document.addEventListener('keydown', onKey);
  onToken(() => stream && connectStream());
}

export async function start() {
  wire();
  const selected = $('[role="tab"][aria-selected="true"]');
  if (selected) state.view = selected.dataset.view;
  await loadAll();
  connectStream();
  const hash = new URLSearchParams(location.hash.slice(1));
  for (const feature of features) {
    for (const [key, open] of Object.entries(feature.hash ?? {})) if (hash.get(key)) open(hash.get(key));
  }
}
