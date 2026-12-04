// Chronoscope: incident console for the Museum of Time (défi D).
// Plain ES module, no build step. Log text comes from browsers and is untrusted:
// the DOM is only ever built with createElement and text nodes, never parsed from strings.

const TOKEN_KEY = 'chronoscope.token';
/**
 * Where the API lives, from where the console is served: '' at /admin/,
 * '/api' at /api/admin/ behind the reverse proxy (which strips /api before the backend).
 */
const BASE = location.pathname.replace(/\/admin(\/.*)?$/, '');
const LOCALE = 'en-GB';

const state = {
  hours: 168,
  view: 'issues',
  status: 'open',
  component: null,
  range: null,
  level: '',
  q: '',
  fingerprint: null,
  requestId: null,
  stats: null,
  issues: [],
  logEntries: [],
  selected: null,
  detail: null,
  cursor: -1,
  ribbonCursor: -1,
  live: true,
  missed: 0,
  trust: '',
  players: [],
  anticheat: null,
  player: null,
};

// ---------- DOM helpers ----------

const $ = (selector, root = document) => root.querySelector(selector);

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key === 'style') for (const [prop, v] of Object.entries(value)) el.style.setProperty(prop, v);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

// ---------- Formatting ----------

const fmtTime = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fmtShortTime = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });
const fmtDay = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric' });
const fmtFull = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

function ago(iso) {
  const seconds = (Date.parse(iso) - Date.now()) / 1000;
  const abs = Math.abs(seconds);
  if (abs < 45) return 'just now';
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour');
  return rtf.format(Math.round(seconds / 86400), 'day');
}

const withKey = (label, key) => [label, ' ', h('kbd', { 'aria-hidden': 'true' }, key)];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const short = (text, max = 90) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

// ---------- API ----------

let tokenPrompt = null;

function askToken() {
  if (tokenPrompt) return tokenPrompt;
  const dialog = $('#token-dialog');
  const form = $('#token-form');
  const input = $('#token-input');
  tokenPrompt = new Promise((resolve) => {
    const onSubmit = (event) => {
      event.preventDefault();
      const token = input.value.trim();
      if (!token) return;
      sessionStorage.setItem(TOKEN_KEY, token);
      form.removeEventListener('submit', onSubmit);
      dialog.close();
      tokenPrompt = null;
      // The live stream authenticates with the token too: reconnect it.
      if (stream) connectStream();
      resolve();
    };
    form.addEventListener('submit', onSubmit);
    // Esc would leave the page half-loaded: the data is locked, so keep asking.
    dialog.addEventListener('cancel', (event) => event.preventDefault(), { once: true });
    input.value = '';
    dialog.showModal();
    input.focus();
  });
  return tokenPrompt;
}

async function api(path, init = {}) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const headers = {
    ...(init.body ? { 'content-type': 'application/json' } : {}),
    ...(token ? { 'x-admin-token': token } : {}),
  };
  const response = await fetch(`${BASE}${path}`, { ...init, headers });
  if (response.status === 401) {
    await askToken();
    return api(path, init);
  }
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} on ${path}`);
  const type = response.headers.get('content-type') ?? '';
  return type.includes('json') ? response.json() : response.text();
}

const query = (params) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== null && value !== undefined && value !== '') search.set(key, value);
  return search.toString();
};

// ---------- Loading ----------

async function loadAll() {
  try {
    const [stats, issues, anticheat] = await Promise.all([
      api(`/logs/stats?${query({ hours: state.hours })}`),
      api(`/issues?${query({ hours: state.hours, status: state.status, component: state.component })}`),
      api(`/anticheat?${query({ hours: state.hours })}`),
    ]);
    state.stats = stats;
    state.issues = issues;
    state.anticheat = anticheat;
    renderHeadline();
    renderRibbon();
    renderHealth();
    if (state.view === 'issues') renderIssues();
    else if (state.view === 'players') await loadPlayers();
    else await loadLog();
    renderFilters();
  } catch (error) {
    toast('Could not load data', error.message);
  }
}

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

let refreshTimer;
function refreshSoon() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    const [stats, issues, anticheat] = await Promise.all([
      api(`/logs/stats?${query({ hours: state.hours })}`),
      api(`/issues?${query({ hours: state.hours, status: state.status, component: state.component })}`),
      api(`/anticheat?${query({ hours: state.hours })}`),
    ]);
    state.stats = stats;
    state.issues = issues;
    state.anticheat = anticheat;
    renderHeadline();
    renderRibbon();
    renderHealth();
    if (state.view === 'issues') renderIssues();
    if (state.view === 'players') renderPlayers(await api(`/players?${query({ trust: state.trust, limit: 200 })}`));
  }, 1200);
}

// ---------- Headline ----------

function renderHeadline() {
  const { buckets, spikes, openIssues } = state.stats;
  const errors = buckets.reduce((sum, b) => sum + b.error, 0);
  const warnings = buckets.reduce((sum, b) => sum + b.warn, 0);
  const windowLabel = state.hours === 1 ? 'last hour' : state.hours === 24 ? 'last 24h' : 'last 7 days';
  const metric = (value, label, tone) => h('div', { class: `metric ${tone}` }, h('strong', {}, value), h('span', {}, label));
  $('#headline').replaceChildren(
    metric(openIssues, 'unresolved', openIssues ? 'alert' : 'calm'),
    metric(errors, `errors · ${windowLabel}`, errors ? 'alert' : 'calm'),
    metric(warnings, 'warnings', ''),
    metric(spikes.length, spikes.length === 1 ? 'spike' : 'spikes', spikes.length ? 'alert' : ''),
    state.anticheat ? metric(state.anticheat.blocked, 'cheaters blocked', state.anticheat.blocked ? 'alert' : '') : null,
  );
}

// ---------- Time ribbon ----------

function bucketRange(bucket) {
  const from = bucket.start;
  const to = new Date(Date.parse(bucket.start) + state.stats.bucketMinutes * 60_000).toISOString();
  return { from, to };
}

function renderRibbon() {
  const { buckets, spikes } = state.stats;
  const spikeSet = new Set(spikes);
  const max = Math.max(1, ...buckets.map((b) => b.error + b.warn));
  if (state.ribbonCursor < 0 || state.ribbonCursor >= buckets.length) {
    const lastSpike = buckets.findLastIndex((b) => spikeSet.has(b.start));
    state.ribbonCursor = lastSpike >= 0 ? lastSpike : buckets.length - 1;
  }
  const nowMs = Date.now();

  const bars = buckets.map((bucket, index) => {
    const start = new Date(bucket.start);
    const end = Date.parse(bucket.start) + state.stats.bucketMinutes * 60_000;
    const isSpike = spikeSet.has(bucket.start);
    const selected = state.range?.from === bucket.start;
    const dayStart = state.hours > 24 && start.getHours() === 0 && start.getMinutes() === 0;
    const label = `${fmtFull.format(start)}: ${plural(bucket.error, 'error')}, ${plural(bucket.warn, 'warning')}${isSpike ? ', spike' : ''}`;
    return h(
      'button',
      {
        type: 'button',
        class: ['bucket', isSpike && 'spike', dayStart && 'day-start', nowMs >= Date.parse(bucket.start) && nowMs < end && 'now'].filter(Boolean).join(' '),
        'aria-label': label,
        title: label,
        'aria-current': selected ? 'true' : null,
        tabindex: index === state.ribbonCursor ? '0' : '-1',
        dataset: { index: String(index) },
        onclick: () => selectRange(index),
      },
      bucket.warn ? h('span', { class: 'bar-warn', style: { height: `${(bucket.warn / max) * 100}%` } }) : null,
      bucket.error ? h('span', { class: 'bar-error', style: { height: `${(bucket.error / max) * 100}%` } }) : null,
    );
  });
  $('#ribbon').replaceChildren(...bars);
  renderAxis(buckets);
}

function renderAxis(buckets) {
  const labels = [];
  const total = buckets.length;
  buckets.forEach((bucket, index) => {
    const date = new Date(bucket.start);
    let text = null;
    if (state.hours > 24 && date.getHours() === 0 && date.getMinutes() === 0) text = fmtDay.format(date);
    else if (state.hours === 24 && date.getMinutes() === 0 && date.getHours() % 3 === 0) text = fmtShortTime.format(date);
    else if (state.hours === 1 && date.getMinutes() % 10 === 0) text = fmtShortTime.format(date);
    if (text && index > 0 && index < total - 2) labels.push(h('span', { style: { left: `${(index / total) * 100}%` } }, text));
  });
  labels.push(h('span', { class: 'now', style: { left: 'calc(100% - 14px)' } }, 'now'));
  $('#ribbon-axis').replaceChildren(...labels);
}

function moveRibbon(delta, absolute) {
  const count = state.stats.buckets.length;
  state.ribbonCursor = absolute !== undefined ? absolute : Math.min(count - 1, Math.max(0, state.ribbonCursor + delta));
  for (const bucket of $('#ribbon').children) bucket.setAttribute('tabindex', bucket.dataset.index === String(state.ribbonCursor) ? '0' : '-1');
  $('#ribbon').children[state.ribbonCursor]?.focus();
}

function selectRange(index) {
  const bucket = state.stats.buckets[index];
  state.ribbonCursor = index;
  if (state.range?.from === bucket.start) {
    clearRange();
    return;
  }
  state.range = bucketRange(bucket);
  setView('log');
}

function clearRange() {
  state.range = null;
  renderRibbon();
  if (state.view === 'log') loadLog().then(renderFilters);
  renderFilters();
}

// ---------- Health board ----------

function renderHealth() {
  const tiles = state.stats.components.map((c) => {
    const pressed = state.component === c.component;
    const numbers = c.errorsLastDay
      ? `${plural(c.errorsLastHour, 'error')} 1h · ${c.errorsLastDay} 24h${c.lastErrorAt ? ` · last ${ago(c.lastErrorAt)}` : ''}`
      : 'quiet for 24h';
    return h(
      'li',
      {},
      h(
        'button',
        {
          type: 'button',
          class: c.status,
          'aria-pressed': String(pressed),
          'aria-label': `${c.component}: ${c.status}, ${numbers}. ${pressed ? 'Remove filter' : 'Filter on it'}`,
          onclick: () => {
            state.component = pressed ? null : c.component;
            loadAll();
          },
        },
        h('span', { class: 'name' }, h('span', { class: `lamp ${c.status}` }), c.component, h('span', { class: 'status-word' }, c.status)),
        h('span', { class: 'numbers' }, numbers),
      ),
    );
  });
  $('#health').replaceChildren(...tiles);
}

// ---------- Filters ----------

function renderFilters() {
  const chips = [];
  const chip = (label, clear) => h('button', { type: 'button', class: 'chip-button', 'aria-label': `Remove filter ${label}`, onclick: clear }, label);
  if (state.range) {
    const from = new Date(state.range.from);
    chips.push(chip(`${fmtFull.format(from)} – ${fmtShortTime.format(new Date(state.range.to))}`, clearRange));
  }
  if (state.component) chips.push(chip(state.component, () => { state.component = null; loadAll(); }));
  if (state.view === 'log' && state.fingerprint) chips.push(chip(`issue ${state.fingerprint}`, () => { state.fingerprint = null; loadLog().then(renderFilters); }));
  if (state.view === 'log' && state.requestId) chips.push(chip(state.requestId, () => { state.requestId = null; loadLog().then(renderFilters); }));
  $('#active-filters').replaceChildren(...chips);
}

// ---------- Issues list ----------

function tag(text, cls = '') {
  return h('span', { class: `tag ${cls}` }, text);
}

function renderIssues() {
  const body = $('#list-body');
  if (state.issues.length === 0) {
    body.replaceChildren(
      h('div', { class: 'empty' }, h('strong', {}, state.status === 'open' ? 'Nothing open.' : 'No issues here.'), state.status === 'open' ? 'The coffee can stay hot.' : 'Try another status or time window.'),
    );
    return;
  }
  if (state.cursor >= state.issues.length) state.cursor = state.issues.length - 1;
  body.replaceChildren(
    ...state.issues.map((issue, index) =>
      h(
        'button',
        {
          type: 'button',
          class: `issue level-${issue.level}`,
          'aria-current': state.selected === issue.fingerprint ? 'true' : null,
          dataset: { index: String(index), fingerprint: issue.fingerprint },
          onclick: () => {
            state.cursor = index;
            openIssue(issue.fingerprint);
          },
        },
        h(
          'span',
          { class: 'row' },
          tag(issue.level, `level-${issue.level}`),
          tag(issue.component),
          issue.regressed ? tag('regression', 'regressed') : null,
          issue.status !== 'open' ? tag(issue.status, `status-${issue.status}`) : null,
          h('span', { class: 'count', 'aria-label': plural(issue.count, 'occurrence') }, issue.count),
        ),
        h('span', { class: 'title' }, issue.title),
        h(
          'span',
          { class: 'meta' },
          tag(`ping ${issue.diagnosis.owner}`, 'owner'),
          h('span', {}, plural(issue.sessions, 'session')),
          h('span', { title: fmtFull.format(new Date(issue.lastSeen)) }, `last ${ago(issue.lastSeen)}`),
          issue.diagnosis.ruleId !== 'unknown' ? h('span', {}, `diagnosed: ${issue.diagnosis.ruleId}`) : null,
        ),
      ),
    ),
  );
}

// ---------- Log view ----------

function matchesLogFilters(entry) {
  if (state.range) return false;
  if (state.level && entry.level !== state.level) return false;
  if (state.component && entry.component !== state.component) return false;
  if (state.fingerprint && entry.fingerprint !== state.fingerprint) return false;
  if (state.requestId && entry.requestId !== state.requestId) return false;
  if (state.q && !entry.message.toLowerCase().includes(state.q.toLowerCase())) return false;
  return true;
}

function logRow(entry, fresh = false) {
  const date = new Date(entry.timestamp);
  return h(
    'div',
    { class: `log-row${fresh ? ' fresh' : ''}`, role: 'listitem' },
    h('span', { class: 'time', title: fmtFull.format(date) }, fmtTime.format(date)),
    tag(entry.level, `level-${entry.level}`),
    h(
      'span',
      { class: 'body' },
      h('span', { class: 'msg' }, entry.message),
      h(
        'span',
        { class: 'sub' },
        tag(entry.component),
        entry.requestId
          ? h('button', { type: 'button', class: 'link-button mono', title: 'Show this request', onclick: () => filterRequest(entry.requestId) }, entry.requestId)
          : null,
        entry.sessionId
          ? h('button', { type: 'button', class: 'link-button mono', title: 'Replay this session', onclick: () => openTrace(entry.sessionId) }, `▶ ${entry.sessionId}`)
          : null,
        entry.fingerprint
          ? h('button', { type: 'button', class: 'link-button', onclick: () => openIssue(entry.fingerprint) }, 'open issue')
          : null,
      ),
    ),
  );
}

function renderLog() {
  const body = $('#list-body');
  if (state.logEntries.length === 0) {
    body.replaceChildren(h('div', { class: 'empty' }, h('strong', {}, 'No entries.'), 'Nothing matches these filters.'));
    return;
  }
  const summary = state.range
    ? h('div', { class: 'empty' }, `${plural(state.logEntries.filter((e) => e.level === 'error').length, 'error')} in this slice of time, across ${plural(new Set(state.logEntries.map((e) => e.fingerprint).filter(Boolean)).size, 'issue')}.`)
    : null;
  body.replaceChildren(...[summary, h('div', { role: 'list', 'aria-label': 'Log entries, newest first' }, state.logEntries.map((e) => logRow(e)))].filter(Boolean));
}

function filterRequest(requestId) {
  state.requestId = requestId;
  state.range = null;
  setView('log');
}

// ---------- Views ----------

function setView(view) {
  state.view = view;
  for (const tab of document.querySelectorAll('[role="tab"]')) tab.setAttribute('aria-selected', String(tab.dataset.view === view));
  $('#list-body').setAttribute('aria-labelledby', `tab-${view}`);
  $('#issue-filters').hidden = view !== 'issues';
  $('#log-filters').hidden = view !== 'log';
  $('#player-filters').hidden = view !== 'players';
  renderRibbon();
  if (view === 'issues') {
    state.fingerprint = null;
    state.requestId = null;
    renderIssues();
    renderFilters();
  } else if (view === 'players') {
    loadPlayers().catch((error) => toast('Could not load players', error.message));
  } else {
    loadLog().then(renderFilters);
  }
}

// ---------- Issue detail ----------

function splitContext(context = {}) {
  const { breadcrumbs = [], stack, error, ...rest } = context;
  const trace = stack ?? error?.stack;
  if (error && typeof error === 'object') {
    const { stack: _ignored, ...errorRest } = error;
    if (Object.keys(errorRest).length) rest.error = errorRest;
  }
  return { breadcrumbs, trace, rest };
}

function stackBlock(trace) {
  const lines = trace.split('\n').map((line) => {
    const own = /^\s*at /.test(line) && !/node_modules|node:internal/.test(line);
    return h('span', { class: own ? 'own' : /^\s*at /.test(line) ? 'dim' : '' }, `${line}\n`);
  });
  return h('pre', { class: 'code', tabindex: '0', 'aria-label': 'Stack trace' }, lines);
}

function sparkline(counts, large = false) {
  const max = Math.max(1, ...counts);
  return h(
    'span',
    { class: `spark${large ? ' large' : ''}`, role: 'img', 'aria-label': `${counts.reduce((a, b) => a + b, 0)} occurrences in the last 24 hours, hour by hour` },
    counts.map((n) => h('i', { class: n && n === max ? 'hot' : '', style: { height: `${Math.max(4, (n / max) * 100)}%` }, title: String(n) })),
  );
}

function breadcrumbTimeline(breadcrumbs, finalEntry) {
  const items = breadcrumbs.map((crumb) =>
    h(
      'li',
      { class: 'crumb' },
      h('span', { class: 't' }, fmtTime.format(new Date(crumb.at))),
      h('span', { class: 'node', 'aria-hidden': 'true' }),
      h('span', { class: 'what' }, h('span', { class: 'msg' }, `${crumb.type}: ${crumb.message}`)),
    ),
  );
  if (finalEntry) {
    items.push(
      h(
        'li',
        { class: `level-${finalEntry.level} focus` },
        h('span', { class: 't' }, fmtTime.format(new Date(finalEntry.context?.clientTime ?? finalEntry.timestamp))),
        h('span', { class: 'node', 'aria-hidden': 'true' }),
        h('span', { class: 'what' }, h('span', { class: 'msg' }, finalEntry.message)),
      ),
    );
  }
  return h('ol', { class: 'timeline' }, items);
}

async function openIssue(fingerprint) {
  try {
    const detail = await api(`/issues/${fingerprint}`);
    state.selected = fingerprint;
    state.detail = detail;
    history.replaceState(null, '', `#issue=${fingerprint}`);
    renderDetail();
    if (state.view === 'issues') renderIssues();
  } catch (error) {
    toast('Could not open issue', error.message);
  }
}

function renderDetail() {
  const issue = state.detail;
  const latest = issue.occurrences[0];
  const { breadcrumbs, trace, rest } = splitContext(latest?.context);
  const d = issue.diagnosis;

  const statusButtons = [];
  if (issue.status === 'open') statusButtons.push(h('button', { type: 'button', class: 'ghost', 'aria-keyshortcuts': 'a', onclick: () => setStatus('acknowledged') }, withKey('Acknowledge', 'a')));
  if (issue.status !== 'resolved') statusButtons.push(h('button', { type: 'button', class: 'primary', 'aria-keyshortcuts': 'r', onclick: () => setStatus('resolved') }, withKey('Mark resolved', 'r')));
  else statusButtons.push(h('button', { type: 'button', class: 'ghost', 'aria-keyshortcuts': 'r', onclick: () => setStatus('open') }, withKey('Reopen', 'r')));

  const fact = (label, value, small) => h('div', {}, h('dt', {}, label), h('dd', {}, value, small ? h('small', {}, small) : null));

  const note = h('textarea', { id: 'note', rows: '2', placeholder: 'What you found, what you tried…', 'aria-label': 'Admin note' });
  note.value = issue.note ?? '';

  const panel = $('#detail');
  panel.replaceChildren(
    h(
      'div',
      { class: 'detail-head' },
      h(
        'div',
        { class: 'eyebrow' },
        tag(issue.level, `level-${issue.level}`),
        tag(issue.component),
        tag(issue.status, `status-${issue.status}`),
        issue.regressed ? tag('regression: came back after being resolved', 'regressed') : null,
        h('code', { class: 'tag', title: 'Fingerprint: same error, same place in the code' }, issue.fingerprint),
      ),
      h('h2', { id: 'detail-title', tabindex: '-1' }, issue.title),
      h(
        'div',
        { class: 'actions' },
        statusButtons,
        h('button', { type: 'button', class: 'ghost', 'aria-keyshortcuts': 'c', onclick: copyTicket }, withKey('Copy hand-off ticket', 'c')),
        latest?.sessionId ? h('button', { type: 'button', class: 'ghost', 'aria-keyshortcuts': 't', onclick: () => openTrace(latest.sessionId) }, withKey('Replay session', 't')) : null,
        typeof latest?.context?.playerId === 'string' ? h('button', { type: 'button', class: 'ghost', onclick: () => openPlayer(latest.context.playerId) }, "Open the player's moves") : null,
        h('button', { type: 'button', class: 'ghost', onclick: () => { state.fingerprint = issue.fingerprint; state.range = null; setView('log'); } }, 'All occurrences'),
      ),
    ),
    h(
      'dl',
      { class: 'facts' },
      fact('Occurrences', issue.count, `in ${plural(issue.sessions, 'session')}`),
      fact('First seen', ago(issue.firstSeen), fmtFull.format(new Date(issue.firstSeen))),
      fact('Last seen', ago(issue.lastSeen), fmtFull.format(new Date(issue.lastSeen))),
      fact('Owner', d.owner, 'who to ping'),
    ),
    h(
      'section',
      { class: `placard ${d.confidence}`, 'aria-labelledby': 'cause-title' },
      h('div', { class: 'placard-title' }, h('h3', { id: 'cause-title' }, d.ruleId === 'unknown' ? 'Not seen before' : 'Probable cause'), h('span', { class: 'confidence' }, `${d.confidence} confidence · rule ${d.ruleId}`)),
      h('p', { class: 'cause' }, d.cause),
      h('dl', { class: 'next' }, h('dt', {}, 'Next action'), h('dd', {}, d.action), h('dt', {}, 'Ping'), h('dd', {}, d.owner)),
    ),
    h('section', { class: 'block' }, h('div', { class: 'block-head' }, h('h3', {}, 'Last 24 hours'), h('span', { class: 'hint' }, 'one bar per hour')), sparkline(issue.hourly, true)),
    breadcrumbs.length
      ? h('section', { class: 'block' }, h('div', { class: 'block-head' }, h('h3', {}, 'What the user did just before'), h('span', { class: 'hint' }, 'breadcrumbs from the browser')), breadcrumbTimeline(breadcrumbs, latest))
      : null,
    trace ? h('section', { class: 'block' }, h('div', { class: 'block-head' }, h('h3', {}, 'Stack trace'), h('span', { class: 'hint' }, 'our code is highlighted')), stackBlock(trace)) : null,
    Object.keys(rest).length
      ? h('section', { class: 'block' }, h('div', { class: 'block-head' }, h('h3', {}, 'Context')), h('pre', { class: 'code', tabindex: '0', 'aria-label': 'Context' }, JSON.stringify(rest, null, 2)))
      : null,
    h(
      'section',
      { class: 'block' },
      h('div', { class: 'block-head' }, h('h3', {}, 'Recent occurrences')),
      h(
        'ul',
        { class: 'occurrences' },
        issue.occurrences.slice(0, 8).map((o) =>
          h(
            'li',
            {},
            h('span', { class: 'when', title: o.timestamp }, `${fmtFull.format(new Date(o.timestamp))}`),
            o.requestId ? h('button', { type: 'button', class: 'link-button mono', onclick: () => filterRequest(o.requestId) }, o.requestId) : null,
            o.sessionId ? h('button', { type: 'button', class: 'link-button mono', onclick: () => openTrace(o.sessionId) }, `▶ ${o.sessionId}`) : null,
            o.context?.userAgent ? h('span', { class: 'hint', title: o.context.userAgent }, short(String(o.context.userAgent), 40)) : null,
          ),
        ),
      ),
    ),
    h(
      'section',
      { class: 'block' },
      h('div', { class: 'block-head' }, h('h3', {}, 'Admin note')),
      h(
        'form',
        {
          class: 'note-form',
          onsubmit: async (event) => {
            event.preventDefault();
            await api(`/issues/${issue.fingerprint}`, { method: 'PATCH', body: JSON.stringify({ note: note.value }) });
            toast('Note saved', issue.title, 'ok');
          },
        },
        note,
        h('button', { type: 'submit', class: 'ghost' }, 'Save'),
      ),
    ),
  );
}

async function setStatus(status) {
  if (!state.detail) return;
  const { fingerprint, title } = state.detail;
  await api(`/issues/${fingerprint}`, { method: 'PATCH', body: JSON.stringify({ status }) });
  toast(`Marked ${status}`, title, 'ok');
  await openIssue(fingerprint);
  refreshSoon();
}

async function copyTicket() {
  if (!state.detail) return;
  const consoleUrl = `${location.origin}${location.pathname}`;
  const text = await api(`/issues/${state.detail.fingerprint}/report?${query({ consoleUrl })}`);
  try {
    await navigator.clipboard.writeText(text);
    toast('Ticket copied', 'Paste it in the team chat or an issue.', 'ok');
  } catch {
    const area = $('#ticket-text');
    area.value = text;
    $('#ticket-dialog').showModal();
    area.select();
  }
}

// ---------- Session replay ----------

async function openTrace(sessionId) {
  try {
    const entries = await api(`/logs/trace/${encodeURIComponent(sessionId)}`);
    history.replaceState(null, '', `#session=${sessionId}`);
    renderTrace(sessionId, entries);
  } catch (error) {
    toast('Could not replay session', error.message);
  }
}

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
    if (crumb) {
      return h(
        'li',
        { class: 'crumb' },
        h('span', { class: 't' }, fmtTime.format(new Date(crumb.at))),
        h('span', { class: 'node', 'aria-hidden': 'true' }),
        h('span', { class: 'what' }, h('span', { class: 'msg' }, `${crumb.type}: ${crumb.message}`)),
      );
    }
    const backend = entry.component.startsWith('backend');
    return h(
      'li',
      { class: `level-${entry.level}${backend ? ' backend' : ''}${entry.fingerprint && entry.fingerprint === state.selected ? ' focus' : ''}` },
      h('span', { class: 't' }, fmtTime.format(new Date(entry.timestamp))),
      h('span', { class: 'node', 'aria-hidden': 'true' }),
      h(
        'span',
        { class: 'what' },
        h('span', { class: 'msg' }, entry.message),
        h(
          'span',
          { class: 'sub' },
          tag(entry.component),
          entry.requestId ? h('button', { type: 'button', class: 'link-button mono', onclick: () => filterRequest(entry.requestId) }, entry.requestId) : null,
          entry.fingerprint ? h('button', { type: 'button', class: 'link-button', onclick: () => openIssue(entry.fingerprint) }, 'open issue') : null,
        ),
      ),
    );
  });

  const errors = entries.filter((e) => e.level === 'error').length;
  const first = entries[0];
  const last = entries.at(-1);
  $('#detail').replaceChildren(
    h(
      'div',
      { class: 'detail-head' },
      h('div', { class: 'eyebrow' }, tag('session replay'), h('code', { class: 'tag' }, sessionId)),
      h('h2', { id: 'detail-title', tabindex: '-1' }, 'What happened in this session'),
      h(
        'p',
        { class: 'hint' },
        first ? `${plural(entries.length, 'event')} from ${fmtFull.format(new Date(first.timestamp))} to ${fmtTime.format(new Date(last.timestamp))}, ${plural(errors, 'error')}. Browser clicks and API calls are shown in grey; backend events are indented.` : 'No events for this session.',
      ),
      state.detail ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'ghost', onclick: () => openIssue(state.detail.fingerprint) }, '← Back to issue')) : null,
    ),
    h('section', { class: 'block' }, h('ol', { class: 'timeline', 'aria-label': 'Session events, oldest first' }, items)),
  );
  $('#detail-title').focus();
}

// ---------- Players: the anti-cheat referee ----------

const COMPONENT_COUNT = 4;
const TRUST_LEVEL = { clean: 'info', suspicious: 'warn', blocked: 'error' };
const VERDICT_LEVEL = { ok: 'info', suspicious: 'warn', rejected: 'error' };
const MOVE_LABEL = {
  start: 'New game',
  resume: 'First seen mid-run:',
  discover: 'Inspected',
  earn: 'Earned',
  jump: 'Time jump to',
  finish: 'Prototype repaired:',
  reset: 'Restarted from 2006',
  rollback: 'Rolled back',
  score: 'Casse-Temps',
  settings: 'Settings:',
  update: 'Update',
};
const year = (era) => era.replace(/^e/, '');

async function loadPlayers() {
  const [anticheat, players] = await Promise.all([
    api(`/anticheat?${query({ hours: state.hours })}`),
    api(`/players?${query({ trust: state.trust, limit: 200 })}`),
  ]);
  state.anticheat = anticheat;
  renderHeadline();
  renderPlayers(players);
}

function refereeSummary() {
  const summary = state.anticheat;
  if (!summary) return null;
  const broken = summary.rules.filter((rule) => rule.count).sort((a, b) => b.count - a.count);
  return h(
    'div',
    { class: 'referee-summary' },
    h('p', {}, `${plural(summary.players, 'player')} moved in this window: ${summary.flagged} flagged, ${summary.blocked} blocked by the referee.`),
    broken.length
      ? h(
          'ul',
          { class: 'rule-chips', 'aria-label': 'Rules broken in this window' },
          broken.map((rule) =>
            h('li', { title: rule.explain }, tag(rule.id, `level-${VERDICT_LEVEL[rule.verdict]}`), h('span', { class: 'count' }, rule.count)),
          ),
        )
      : h('p', { class: 'hint' }, 'No rule broken in this window.'),
  );
}

function renderPlayers(players = state.players) {
  state.players = players;
  const body = $('#list-body');
  if (players.length === 0) {
    body.replaceChildren(refereeSummary() ?? '', h('div', { class: 'empty' }, h('strong', {}, 'No players here.'), 'Try another trust level.'));
    return;
  }
  if (state.cursor >= players.length) state.cursor = players.length - 1;
  body.replaceChildren(
    refereeSummary() ?? '',
    ...players.map((player, index) => {
      const flagged = player.suspicious + player.rejected;
      return h(
        'button',
        {
          type: 'button',
          class: `issue player level-${TRUST_LEVEL[player.trust]}`,
          'aria-current': state.player?.playerId === player.playerId ? 'true' : null,
          dataset: { index: String(index) },
          onclick: () => {
            state.cursor = index;
            openPlayer(player.playerId);
          },
        },
        h(
          'span',
          { class: 'row' },
          tag(player.trust, `level-${TRUST_LEVEL[player.trust]}`),
          tag(year(player.currentEra)),
          player.finished ? tag('finished', 'status-resolved') : null,
          player.verified ? null : tag('unverified', 'regressed'),
          flagged ? h('span', { class: 'count', 'aria-label': plural(flagged, 'flagged move') }, flagged) : null,
        ),
        h('span', { class: 'title' }, player.playerId),
        h(
          'span',
          { class: 'meta' },
          h('span', {}, `${player.componentsEarned.length}/${COMPONENT_COUNT} components`),
          h('span', {}, plural(player.moves, 'move')),
          h('span', { title: fmtFull.format(new Date(player.lastSeen)) }, `last ${ago(player.lastSeen)}`),
        ),
      );
    }),
  );
}

async function openPlayer(playerId) {
  try {
    state.player = await api(`/players/${encodeURIComponent(playerId)}`);
    history.replaceState(null, '', `#player=${playerId}`);
    renderPlayer();
    if (state.view === 'players') renderPlayers();
  } catch (error) {
    toast('Could not open player', error.message);
  }
}

function renderPlayer() {
  const player = state.player;
  const fact = (label, value, small) => h('div', {}, h('dt', {}, label), h('dd', {}, value, small ? h('small', {}, small) : null));
  const verdict = {
    blocked: `The referee refused ${plural(player.rejected, 'move')}: this run tried something no click in the game can do. Its state stayed at the last legal move.`,
    suspicious: `${plural(player.suspicious, 'move')} flagged as unlikely. A human could still do it: read the trace before judging.`,
    clean: 'Every move was legal.',
  }[player.trust];

  const items = player.trace.map((move) =>
    h(
      'li',
      { class: `level-${VERDICT_LEVEL[move.verdict]}` },
      h('span', { class: 't', title: fmtFull.format(new Date(move.at)) }, fmtTime.format(new Date(move.at))),
      h('span', { class: 'node', 'aria-hidden': 'true' }),
      h(
        'span',
        { class: 'what' },
        h('span', { class: 'msg' }, `${MOVE_LABEL[move.kind] ?? move.kind}${move.subject ? ` ${move.kind === 'jump' ? year(move.subject) : move.subject}` : ''} `, move.verdict === 'ok' ? null : tag(move.verdict, `level-${VERDICT_LEVEL[move.verdict]}`)),
        move.findings.map((finding) => h('span', { class: 'finding' }, h('code', {}, finding.rule), ` ${finding.detail}`)),
        h(
          'span',
          { class: 'sub' },
          tag(year(move.era)),
          move.sessionId ? h('button', { type: 'button', class: 'link-button mono', title: 'Replay this session', onclick: () => openTrace(move.sessionId) }, `▶ ${move.sessionId}`) : null,
          move.requestId ? h('button', { type: 'button', class: 'link-button mono', title: 'Show this request', onclick: () => filterRequest(move.requestId) }, move.requestId) : null,
        ),
      ),
    ),
  );

  $('#detail').replaceChildren(
    h(
      'div',
      { class: 'detail-head' },
      h(
        'div',
        { class: 'eyebrow' },
        tag('player run'),
        tag(player.trust, `level-${TRUST_LEVEL[player.trust]}`),
        player.verified ? tag('checked from the first move', 'status-resolved') : tag('unverified: first seen mid-run', 'regressed'),
      ),
      h('h2', { id: 'detail-title', class: 'mono', tabindex: '-1' }, player.playerId),
      h('p', { class: 'hint' }, verdict),
    ),
    h(
      'dl',
      { class: 'facts' },
      fact('Era', year(player.currentEra), player.finished ? 'back in 2046' : 'where the run is'),
      fact('Components', `${player.componentsEarned.length}/${COMPONENT_COUNT}`),
      fact('Exhibits', player.discovered.length, 'inspected'),
      fact('Flagged', player.suspicious + player.rejected, `${player.rejected} refused`),
    ),
    h(
      'section',
      { class: 'block' },
      h('div', { class: 'block-head' }, h('h3', {}, 'Moves'), h('span', { class: 'hint' }, `oldest first, ${fmtFull.format(new Date(player.firstSeen))} to ${fmtTime.format(new Date(player.lastSeen))}`)),
      h('ol', { class: 'timeline moves', 'aria-label': 'Moves, oldest first' }, items),
    ),
  );
  $('#detail-title').focus();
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

function onEntry({ entry, issue }) {
  if (!state.live) {
    state.missed += 1;
    setLiveState(true);
    return;
  }
  if (state.view === 'log' && matchesLogFilters(entry)) {
    state.logEntries.unshift(entry);
    const list = $('#list-body [role="list"]');
    if (list) list.prepend(logRow(entry, true));
    else renderLog();
  }
  if (entry.component === 'backend.anticheat' && typeof entry.context?.playerId === 'string') {
    const refused = entry.context.verdict === 'rejected';
    toast(`${refused ? 'Cheat refused' : 'Suspicious move'} · ${entry.context.playerId}`, short(String(entry.context.detail ?? entry.message)), refused ? 'error' : 'warn', () => openPlayer(entry.context.playerId));
  }
  if (entry.level === 'error') {
    const kind = issue?.regressed ? 'Regression' : issue?.isNew ? 'New issue' : 'Error';
    toast(`${kind} · ${entry.component}`, short(entry.message), 'error', entry.fingerprint ? () => openIssue(entry.fingerprint) : null);
  }
  if (entry.level !== 'info') refreshSoon();
}

// ---------- Toasts ----------

function toast(title, text, tone = 'error', onClick = null) {
  const el = h(
    onClick ? 'button' : 'div',
    { class: `toast ${tone}`, type: onClick ? 'button' : null, onclick: onClick },
    h('strong', {}, title),
    text ? h('span', {}, text) : null,
  );
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 6000);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
}

// ---------- Keyboard ----------

function moveCursor(delta) {
  const items = [...document.querySelectorAll('#list-body .issue')];
  if (!items.length) return;
  state.cursor = Math.min(items.length - 1, Math.max(0, state.cursor + delta));
  items[state.cursor].focus();
}

function onKey(event) {
  if (event.target.closest('input, textarea, select, dialog') || event.metaKey || event.ctrlKey || event.altKey) return;
  const actions = {
    j: () => moveCursor(1),
    k: () => moveCursor(-1),
    a: () => state.detail?.status === 'open' && setStatus('acknowledged'),
    r: () => state.detail && setStatus(state.detail.status === 'resolved' ? 'open' : 'resolved'),
    c: copyTicket,
    t: () => state.detail?.occurrences[0]?.sessionId && openTrace(state.detail.occurrences[0].sessionId),
    l: () => $('#live-toggle').click(),
    1: () => setView('issues'),
    2: () => setView('log'),
    3: () => setView('players'),
    '/': () => {
      if (state.view !== 'log') setView('log');
      $('#search').focus();
    },
    '?': () => $('#help-dialog').showModal(),
    Escape: () => state.range && clearRange(),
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
      state.ribbonCursor = -1;
      for (const b of document.querySelectorAll('.segmented button')) b.setAttribute('aria-pressed', String(b === button));
      loadAll();
    });
  }
  for (const tab of document.querySelectorAll('[role="tab"]')) tab.addEventListener('click', () => setView(tab.dataset.view));
  $('#trust-filter').addEventListener('change', (event) => {
    state.trust = event.target.value;
    loadPlayers().catch((error) => toast('Could not load players', error.message));
  });
  $('#status-filter').addEventListener('change', (event) => {
    state.status = event.target.value;
    loadAll();
  });
  $('#level-filter').addEventListener('change', (event) => {
    state.level = event.target.value;
    loadLog();
  });
  let searchTimer;
  $('#search').addEventListener('input', (event) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = event.target.value.trim();
      loadLog();
    }, 250);
  });
  $('#live-toggle').addEventListener('click', () => {
    state.live = !state.live;
    if (state.live && state.missed) {
      state.missed = 0;
      loadAll();
    }
    setLiveState($('#live-toggle').dataset.state !== 'offline');
  });
  $('#help-button').addEventListener('click', () => $('#help-dialog').showModal());
  $('#ribbon').addEventListener('keydown', (event) => {
    const keys = { ArrowLeft: () => moveRibbon(-1), ArrowRight: () => moveRibbon(1), Home: () => moveRibbon(0, 0), End: () => moveRibbon(0, state.stats.buckets.length - 1) };
    if (keys[event.key]) {
      event.preventDefault();
      keys[event.key]();
    }
  });
  document.addEventListener('keydown', onKey);
}

async function start() {
  wire();
  await loadAll();
  connectStream();
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('issue')) openIssue(hash.get('issue'));
  else if (hash.get('session')) openTrace(hash.get('session'));
  else if (hash.get('player')) openPlayer(hash.get('player'));
  setInterval(() => state.stats && renderHealth(), 60_000);
}

start();
