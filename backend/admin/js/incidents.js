// Chronoscope incidents: identical errors grouped, diagnosed and triaged.
// The API calls them issues (/issues); the console says incidents.
import { $, ago, api, fact, fmtFull, fmtTime, h, links, plural, query, short, state, tag, toast, withKey } from './core.js';
import { crumbItem } from './log.js';
import { loadAll, refreshSoon, register, setView } from './shell.js';

Object.assign(state, { status: 'open', incidents: [], selected: null, detail: null });

// ---------- List ----------

function renderIncidents() {
  const body = $('#list-body');
  if (state.incidents.length === 0) {
    const open = state.status === 'open';
    body.replaceChildren(
      h('div', { class: 'empty' }, h('strong', {}, open ? 'Nothing open.' : 'No incidents here.'), open ? 'The coffee can stay hot.' : 'Try another status or time window.'),
    );
    return;
  }
  if (state.cursor >= state.incidents.length) state.cursor = state.incidents.length - 1;
  body.replaceChildren(
    ...state.incidents.map((incident, index) =>
      h(
        'button',
        {
          type: 'button',
          class: `item incident level-${incident.level}`,
          'aria-current': state.selected === incident.fingerprint ? 'true' : null,
          dataset: { index: String(index), fingerprint: incident.fingerprint },
          onclick: () => {
            state.cursor = index;
            void openIncident(incident.fingerprint); // reports its own failure in a toast
          },
        },
        h(
          'span',
          { class: 'row' },
          tag(incident.level, `level-${incident.level}`),
          tag(incident.component),
          incident.regressed ? tag('regression', 'regressed') : null,
          incident.status !== 'open' ? tag(incident.status, `status-${incident.status}`) : null,
          h('span', { class: 'count', 'aria-label': plural(incident.count, 'occurrence') }, incident.count),
        ),
        h('span', { class: 'title' }, incident.title),
        h(
          'span',
          { class: 'meta' },
          tag(`ping ${incident.diagnosis.owner}`, 'owner'),
          h('span', {}, plural(incident.sessions, 'session')),
          h('span', { title: fmtFull.format(new Date(incident.lastSeen)) }, `last ${ago(incident.lastSeen)}`),
          incident.diagnosis.ruleId !== 'unknown' ? h('span', {}, `diagnosed: ${incident.diagnosis.ruleId}`) : null,
        ),
      ),
    ),
  );
}

// ---------- Detail ----------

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
    const frame = /^\s*at /.test(line);
    const own = frame && !/node_modules|node:internal/.test(line);
    return h('span', { class: own ? 'own' : frame ? 'dim' : '' }, `${line}\n`);
  });
  return h('pre', { class: 'code', tabindex: '0', 'aria-label': 'Stack trace' }, lines);
}

function sparkline(counts) {
  const max = Math.max(1, ...counts);
  const total = counts.reduce((a, b) => a + b, 0);
  return h(
    'span',
    { class: 'spark large', role: 'img', 'aria-label': `${total} occurrences in the last 24 hours, hour by hour` },
    counts.map((n) => h('i', { class: n && n === max ? 'hot' : '', style: { height: `${Math.max(4, (n / max) * 100)}%` }, title: String(n) })),
  );
}

function breadcrumbTimeline(breadcrumbs, finalEntry) {
  const items = breadcrumbs.map(crumbItem);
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

const block = (title, hint, ...content) =>
  h('section', { class: 'block' }, h('div', { class: 'block-head' }, h('h3', {}, title), hint ? h('span', { class: 'hint' }, hint) : null), content);

export async function openIncident(fingerprint) {
  try {
    state.detail = await api(`/issues/${fingerprint}`);
    state.selected = fingerprint;
    history.replaceState(null, '', `#issue=${fingerprint}`);
    renderDetail();
    if (state.view === 'incidents') renderIncidents();
  } catch (error) {
    toast('Could not open incident', error.message);
  }
}

function statusButtons(status) {
  const button = (cls, key, label, next) => h('button', { type: 'button', class: cls, 'aria-keyshortcuts': key, onclick: () => setStatus(next) }, withKey(label, key));
  if (status === 'resolved') return [button('ghost', 'r', 'Reopen', 'open')];
  return [status === 'open' ? button('ghost', 'a', 'Acknowledge', 'acknowledged') : null, button('primary', 'r', 'Mark resolved', 'resolved')];
}

function renderDetail() {
  const incident = state.detail;
  const latest = incident.occurrences[0];
  const { breadcrumbs, trace, rest } = splitContext(latest?.context);
  const d = incident.diagnosis;
  const playerId = latest?.context?.playerId;

  const note = h('textarea', { id: 'note', rows: '2', placeholder: 'What you found, what you tried…', 'aria-label': 'Admin note' });
  note.value = incident.note ?? '';
  const saveNote = async (event) => {
    event.preventDefault();
    await api(`/issues/${incident.fingerprint}`, { method: 'PATCH', body: JSON.stringify({ note: note.value }) });
    toast('Note saved', incident.title, 'ok');
  };
  const allOccurrences = () => {
    state.fingerprint = incident.fingerprint;
    state.range = null;
    setView('log');
  };

  // replaceChildren() prints null as the text "null": optional blocks are filtered out first.
  const blocks = [
    h(
      'div',
      { class: 'detail-head' },
      h(
        'div',
        { class: 'eyebrow' },
        tag(incident.level, `level-${incident.level}`),
        tag(incident.component),
        tag(incident.status, `status-${incident.status}`),
        incident.regressed ? tag('regression: came back after being resolved', 'regressed') : null,
        h('code', { class: 'tag', title: 'Fingerprint: same error, same place in the code' }, incident.fingerprint),
      ),
      h('h2', { id: 'detail-title', tabindex: '-1' }, incident.title),
      h(
        'div',
        { class: 'actions' },
        statusButtons(incident.status),
        h('button', { type: 'button', class: 'ghost', 'aria-keyshortcuts': 'c', onclick: copyTicket }, withKey('Copy hand-off ticket', 'c')),
        latest?.sessionId ? h('button', { type: 'button', class: 'ghost', 'aria-keyshortcuts': 't', onclick: () => links.openTrace(latest.sessionId) }, withKey('Replay session', 't')) : null,
        typeof playerId === 'string' && links.openPlayer ? h('button', { type: 'button', class: 'ghost', onclick: () => links.openPlayer(playerId) }, "Open the player's moves") : null,
        h('button', { type: 'button', class: 'ghost', onclick: allOccurrences }, 'All occurrences'),
      ),
    ),
    h(
      'dl',
      { class: 'facts' },
      fact('Occurrences', incident.count, `in ${plural(incident.sessions, 'session')}`),
      fact('First seen', ago(incident.firstSeen), fmtFull.format(new Date(incident.firstSeen))),
      fact('Last seen', ago(incident.lastSeen), fmtFull.format(new Date(incident.lastSeen))),
      fact('Owner', d.owner, 'who to ping'),
    ),
    h(
      'section',
      { class: `placard ${d.confidence}`, 'aria-labelledby': 'cause-title' },
      h('div', { class: 'placard-title' }, h('h3', { id: 'cause-title' }, d.ruleId === 'unknown' ? 'Not seen before' : 'Probable cause'), h('span', { class: 'confidence' }, `${d.confidence} confidence · rule ${d.ruleId}`)),
      h('p', { class: 'cause' }, d.cause),
      h('dl', { class: 'next' }, h('dt', {}, 'Next action'), h('dd', {}, d.action), h('dt', {}, 'Ping'), h('dd', {}, d.owner)),
    ),
    block('Last 24 hours', 'one bar per hour', sparkline(incident.hourly)),
    breadcrumbs.length ? block('What the user did just before', 'breadcrumbs from the browser', breadcrumbTimeline(breadcrumbs, latest)) : null,
    trace ? block('Stack trace', 'our code is highlighted', stackBlock(trace)) : null,
    Object.keys(rest).length ? block('Context', null, h('pre', { class: 'code', tabindex: '0', 'aria-label': 'Context' }, JSON.stringify(rest, null, 2))) : null,
    block(
      'Recent occurrences',
      null,
      h(
        'ul',
        { class: 'occurrences' },
        incident.occurrences.slice(0, 8).map((o) =>
          h(
            'li',
            {},
            h('span', { class: 'when', title: o.timestamp }, fmtFull.format(new Date(o.timestamp))),
            o.requestId ? h('button', { type: 'button', class: 'link-button mono', onclick: () => links.filterRequest(o.requestId) }, o.requestId) : null,
            o.sessionId ? h('button', { type: 'button', class: 'link-button mono', onclick: () => links.openTrace(o.sessionId) }, `▶ ${o.sessionId}`) : null,
            o.context?.userAgent ? h('span', { class: 'hint', title: o.context.userAgent }, short(String(o.context.userAgent), 40)) : null,
          ),
        ),
      ),
    ),
    block('Admin note', null, h('form', { class: 'note-form', onsubmit: saveNote }, note, h('button', { type: 'submit', class: 'ghost' }, 'Save'))),
  ];
  $('#detail').replaceChildren(...blocks.filter(Boolean));
}

async function setStatus(status) {
  if (!state.detail) return;
  const { fingerprint, title } = state.detail;
  try {
    await api(`/issues/${fingerprint}`, { method: 'PATCH', body: JSON.stringify({ status }) });
  } catch (error) {
    toast(`Could not mark ${status}`, error.message);
    return;
  }
  toast(`Marked ${status}`, title, 'ok');
  await openIncident(fingerprint);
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

links.openIncident = openIncident;

// ---------- Wiring ----------

$('#status-filter').addEventListener('change', (event) => {
  state.status = event.target.value;
  void loadAll(); // reports its own failure in a toast
});

register({
  view: 'incidents',
  filters: '#incident-filters',
  async refresh() {
    state.incidents = await api(`/issues?${query({ hours: state.hours, status: state.status, component: state.component })}`);
  },
  load: renderIncidents,
  update: renderIncidents,
  keys: {
    a: () => state.detail?.status === 'open' && setStatus('acknowledged'),
    r: () => state.detail && setStatus(state.detail.status === 'resolved' ? 'open' : 'resolved'),
    c: copyTicket,
    t: () => state.detail?.occurrences[0]?.sessionId && links.openTrace(state.detail.occurrences[0].sessionId),
  },
  onEntry({ entry, issue }) {
    if (entry.level !== 'error') return;
    const kind = issue?.regressed ? 'Regression' : issue?.isNew ? 'New incident' : 'Error';
    toast(`${kind} · ${entry.component}`, short(entry.message), 'error', entry.fingerprint ? () => openIncident(entry.fingerprint) : null);
  },
  hash: { issue: openIncident },
});
