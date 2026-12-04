// Chronoscope time ribbon and health board: when things broke, and where.
import { $, ago, fmtDay, fmtFull, fmtShortTime, h, plural, state } from './core.js';
import { loadAll, register, reloadView, setView, viewOf } from './shell.js';

// ---------- Time ribbon ----------

function renderRibbon() {
  const { buckets, spikes, bucketMinutes } = state.stats;
  const spikeSet = new Set(spikes);
  const max = Math.max(1, ...buckets.map((b) => b.error + b.warn));
  if (state.ribbonCursor < 0 || state.ribbonCursor >= buckets.length) {
    const lastSpike = buckets.findLastIndex((b) => spikeSet.has(b.start));
    state.ribbonCursor = lastSpike >= 0 ? lastSpike : buckets.length - 1;
  }
  const nowMs = Date.now();

  const bars = buckets.map((bucket, index) => {
    const start = new Date(bucket.start);
    const end = start.getTime() + bucketMinutes * 60_000;
    const isSpike = spikeSet.has(bucket.start);
    const dayStart = state.hours > 24 && start.getHours() === 0 && start.getMinutes() === 0;
    const label = `${fmtFull.format(start)}: ${plural(bucket.error, 'error')}, ${plural(bucket.warn, 'warning')}${isSpike ? ', spike' : ''}`;
    return h(
      'button',
      {
        type: 'button',
        class: ['bucket', isSpike && 'spike', dayStart && 'day-start', nowMs >= start.getTime() && nowMs < end && 'now'].filter(Boolean).join(' '),
        'aria-label': label,
        title: label,
        'aria-current': state.range?.from === bucket.start ? 'true' : null,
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
  buckets.forEach((bucket, index) => {
    const date = new Date(bucket.start);
    let text = null;
    if (state.hours > 24 && date.getHours() === 0 && date.getMinutes() === 0) text = fmtDay.format(date);
    else if (state.hours === 24 && date.getMinutes() === 0 && date.getHours() % 3 === 0) text = fmtShortTime.format(date);
    else if (state.hours === 1 && date.getMinutes() % 10 === 0) text = fmtShortTime.format(date);
    if (text && index > 0 && index < buckets.length - 2) labels.push(h('span', { style: { left: `${(index / buckets.length) * 100}%` } }, text));
  });
  labels.push(h('span', { class: 'now', style: { left: 'calc(100% - 14px)' } }, 'now'));
  $('#ribbon-axis').replaceChildren(...labels);
}

function moveRibbon(delta, absolute) {
  const count = state.stats.buckets.length;
  state.ribbonCursor = absolute ?? Math.min(count - 1, Math.max(0, state.ribbonCursor + delta));
  for (const bucket of $('#ribbon').children) bucket.setAttribute('tabindex', bucket.dataset.index === String(state.ribbonCursor) ? '0' : '-1');
  $('#ribbon').children[state.ribbonCursor]?.focus();
}

/** A bar opens that slice of time in the log; clicking it again clears the filter. */
function selectRange(index) {
  const bucket = state.stats.buckets[index];
  state.ribbonCursor = index;
  if (state.range?.from === bucket.start) {
    clearRange();
    return;
  }
  const to = new Date(Date.parse(bucket.start) + state.stats.bucketMinutes * 60_000).toISOString();
  state.range = { from: bucket.start, to };
  if (viewOf('log')) setView('log');
  else render();
}

function clearRange() {
  state.range = null;
  renderRibbon();
  void reloadView();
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
            void loadAll();
          },
        },
        h('span', { class: 'name' }, h('span', { class: `lamp ${c.status}` }), h('span', { class: 'component', title: c.component }, c.component), h('span', { class: 'status-word' }, c.status)),
        h('span', { class: 'numbers' }, numbers),
      ),
    );
  });
  $('#health').replaceChildren(...tiles);
}

function render() {
  renderRibbon();
  renderHealth();
}

$('#ribbon').addEventListener('keydown', (event) => {
  const last = state.stats.buckets.length - 1;
  const keys = { ArrowLeft: () => moveRibbon(-1), ArrowRight: () => moveRibbon(1), Home: () => moveRibbon(0, 0), End: () => moveRibbon(0, last) };
  if (keys[event.key]) {
    event.preventDefault();
    keys[event.key]();
  }
});
for (const button of document.querySelectorAll('.segmented button')) button.addEventListener('click', () => { state.ribbonCursor = -1; });
setInterval(() => state.stats && renderHealth(), 60_000);

register({
  render,
  chips: (chip) => [
    state.range && chip(`${fmtFull.format(new Date(state.range.from))} – ${fmtShortTime.format(new Date(state.range.to))}`, clearRange),
    state.component && chip(state.component, () => { state.component = null; void loadAll(); }),
  ].filter(Boolean),
  keys: { Escape: () => state.range && clearRange() },
});
