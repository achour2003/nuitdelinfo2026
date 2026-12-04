// Chronoscope log view: every entry, filterable, live; and the replay of one session.
import { $, api, fmtFull, fmtTime, h, links, plural, query, state, tag, toast } from './core.js';
import { register, reloadView, setView } from './shell.js';

Object.assign(state, { level: '', q: '', fingerprint: null, requestId: null, logEntries: [] });

async function loadLog() {
  const range = state.range;
  state.logEntries = await api(
    `/logs?${query({
      level: state.level,
      component: state.component,
      q: state.q,
      fingerprint: state.fingerprint,
      requestId: state.requestId,
      since: range ? range.from : new Date(Date.now() - state.hours * 3600_000).toISOString(),
      until: range?.to,
      limit: 300,
    })}`,
  );
  renderLog();
}

function matchesLogFilters(entry) {
  if (state.range) return false;
  if (state.level && entry.level !== state.level) return false;
  if (state.component && entry.component !== state.component) return false;
  if (state.fingerprint && entry.fingerprint !== state.fingerprint) return false;
  if (state.requestId && entry.requestId !== state.requestId) return false;
  if (state.q && !entry.message.toLowerCase().includes(state.q.toLowerCase())) return false;
  return true;
}

/** The ids on an entry, as buttons: request, session, incident. */
export function entryLinks(entry, { session = true } = {}) {
  return [
    entry.requestId
      ? h('button', { type: 'button', class: 'link-button mono', title: 'Show this request', onclick: () => filterRequest(entry.requestId) }, entry.requestId)
      : null,
    session && entry.sessionId
      ? h('button', { type: 'button', class: 'link-button mono', title: 'Replay this session', onclick: () => openTrace(entry.sessionId) }, `▶ ${entry.sessionId}`)
      : null,
    entry.fingerprint && links.openIncident
      ? h('button', { type: 'button', class: 'link-button', onclick: () => links.openIncident(entry.fingerprint) }, 'open incident')
      : null,
  ];
}

function logRow(entry, fresh = false) {
  const date = new Date(entry.timestamp);
  return h(
    'div',
    { class: `log-row${fresh ? ' fresh' : ''}`, role: 'listitem' },
    h('span', { class: 'time', title: fmtFull.format(date) }, fmtTime.format(date)),
    tag(entry.level, `level-${entry.level}`),
    h('span', { class: 'body' }, h('span', { class: 'msg' }, entry.message), h('span', { class: 'sub' }, tag(entry.component), entryLinks(entry))),
  );
}

function renderLog() {
  const body = $('#list-body');
  if (state.logEntries.length === 0) {
    body.replaceChildren(h('div', { class: 'empty' }, h('strong', {}, 'No entries.'), 'Nothing matches these filters.'));
    return;
  }
  const errors = state.logEntries.filter((e) => e.level === 'error').length;
  const incidents = new Set(state.logEntries.map((e) => e.fingerprint).filter(Boolean)).size;
  const summary = state.range ? h('div', { class: 'empty' }, `${plural(errors, 'error')} in this slice of time, across ${plural(incidents, 'incident')}.`) : null;
  body.replaceChildren(...[summary, h('div', { role: 'list', 'aria-label': 'Log entries, newest first' }, state.logEntries.map((e) => logRow(e)))].filter(Boolean));
}

export function filterRequest(requestId) {
  state.requestId = requestId;
  state.range = null;
  setView('log');
}

// ---------- Session replay ----------

export async function openTrace(sessionId) {
  try {
    const entries = await api(`/logs/trace/${encodeURIComponent(sessionId)}`);
    history.replaceState(null, '', `#session=${sessionId}`);
    renderTrace(sessionId, entries);
  } catch (error) {
    toast('Could not replay session', error.message);
  }
}

const timelineItem = (cls, at, ...what) =>
  h('li', { class: cls }, h('span', { class: 't' }, fmtTime.format(new Date(at))), h('span', { class: 'node', 'aria-hidden': 'true' }), h('span', { class: 'what' }, what));

/** A browser breadcrumb (click, navigation, API call) on a timeline. */
export const crumbItem = (crumb) => timelineItem('crumb', crumb.at, h('span', { class: 'msg' }, `${crumb.type}: ${crumb.message}`));

function renderTrace(sessionId, entries) {
  // Breadcrumbs ride along with later entries: merge everything and sort by time.
  const seen = new Set();
  const events = [];
  entries.forEach((entry, order) => {
    for (const crumb of entry.context?.breadcrumbs ?? []) {
      const key = `${crumb.at}|${crumb.type}|${crumb.message}`;
      if (seen.has(key)) continue;
      seen.add(key);
      events.push({ at: Date.parse(crumb.at), order, crumb });
    }
    events.push({ at: Date.parse(entry.context?.clientTime ?? entry.timestamp), order, entry });
  });
  events.sort((a, b) => a.at - b.at || a.order - b.order);

  const items = events.map(({ crumb, entry }) => {
    if (crumb) return crumbItem(crumb);
    const backend = entry.component.startsWith('backend') ? ' backend' : '';
    const focus = entry.fingerprint && entry.fingerprint === state.selected ? ' focus' : '';
    return timelineItem(
      `level-${entry.level}${backend}${focus}`,
      entry.timestamp,
      h('span', { class: 'msg' }, entry.message),
      h('span', { class: 'sub' }, tag(entry.component), entryLinks(entry, { session: false })),
    );
  });

  const errors = entries.filter((e) => e.level === 'error').length;
  const first = entries[0];
  const last = entries.at(-1);
  const back = state.detail && links.openIncident;
  $('#detail').replaceChildren(
    h(
      'div',
      { class: 'detail-head' },
      h('div', { class: 'eyebrow' }, tag('session replay'), h('code', { class: 'tag' }, sessionId)),
      h('h2', { id: 'detail-title', tabindex: '-1' }, 'What happened in this session'),
      h(
        'p',
        { class: 'hint' },
        first
          ? `${plural(entries.length, 'event')} from ${fmtFull.format(new Date(first.timestamp))} to ${fmtTime.format(new Date(last.timestamp))}, ${plural(errors, 'error')}. Browser clicks and API calls are shown in grey; backend events are indented.`
          : 'No events for this session.',
      ),
      back ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'ghost', onclick: () => links.openIncident(state.detail.fingerprint) }, '← Back to incident')) : null,
    ),
    h('section', { class: 'block' }, h('ol', { class: 'timeline', 'aria-label': 'Session events, oldest first' }, items)),
  );
  $('#detail-title').focus();
}

Object.assign(links, { filterRequest, openTrace });

// ---------- Wiring ----------

$('#level-filter').addEventListener('change', (event) => {
  state.level = event.target.value;
  void reloadView();
});
let searchTimer;
$('#search').addEventListener('input', (event) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.q = event.target.value.trim();
    void reloadView();
  }, 250);
});

const dropFilter = (key) => () => {
  state[key] = null;
  void reloadView();
};

register({
  view: 'log',
  filters: '#log-filters',
  load: loadLog,
  leave() {
    state.fingerprint = null;
    state.requestId = null;
  },
  chips: (chip) =>
    state.view === 'log'
      ? [state.fingerprint && chip(`incident ${state.fingerprint}`, dropFilter('fingerprint')), state.requestId && chip(state.requestId, dropFilter('requestId'))].filter(Boolean)
      : [],
  keys: {
    '/': () => {
      if (state.view !== 'log') setView('log');
      $('#search').focus();
    },
  },
  onEntry({ entry }) {
    if (state.view !== 'log' || !matchesLogFilters(entry)) return;
    state.logEntries.unshift(entry);
    const list = $('#list-body [role="list"]');
    if (list) list.prepend(logRow(entry, true));
    else renderLog();
  },
  hash: { session: openTrace },
});
