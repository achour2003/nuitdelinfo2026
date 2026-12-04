// Chronoscope players: what the anti-cheat referee saw, run by run.
import { $, ago, api, fact, fmtFull, fmtTime, h, links, plural, query, short, state, tag, toast } from './core.js';
import { entryLinks } from './log.js';
import { register, reloadView } from './shell.js';

Object.assign(state, { trust: '', players: [], anticheat: null, player: null });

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
  renderPlayers(await api(`/players?${query({ trust: state.trust, limit: 200 })}`));
}

function refereeSummary() {
  const summary = state.anticheat;
  if (!summary) return '';
  const broken = summary.rules.filter((rule) => rule.count).sort((a, b) => b.count - a.count);
  return h(
    'div',
    { class: 'referee-summary' },
    h('p', {}, `${plural(summary.players, 'player')} moved in this window: ${summary.flagged} flagged, ${summary.blocked} blocked by the referee.`),
    broken.length
      ? h(
          'ul',
          { class: 'rule-chips', 'aria-label': 'Rules broken in this window' },
          broken.map((rule) => h('li', { title: rule.explain }, tag(rule.id, `level-${VERDICT_LEVEL[rule.verdict]}`), h('span', { class: 'count' }, rule.count))),
        )
      : h('p', { class: 'hint' }, 'No rule broken in this window.'),
  );
}

function playerRow(player, index) {
  const flagged = player.suspicious + player.rejected;
  return h(
    'button',
    {
      type: 'button',
      class: `item player level-${TRUST_LEVEL[player.trust]}`,
      'aria-current': state.player?.playerId === player.playerId ? 'true' : null,
      dataset: { index: String(index) },
      onclick: () => {
        state.cursor = index;
        void openPlayer(player.playerId); // reports its own failure in a toast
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
}

function renderPlayers(players = state.players) {
  state.players = players;
  const body = $('#list-body');
  if (players.length === 0) {
    body.replaceChildren(refereeSummary(), h('div', { class: 'empty' }, h('strong', {}, 'No players here.'), 'Try another trust level.'));
    return;
  }
  if (state.cursor >= players.length) state.cursor = players.length - 1;
  body.replaceChildren(refereeSummary(), ...players.map(playerRow));
}

export async function openPlayer(playerId) {
  try {
    state.player = await api(`/players/${encodeURIComponent(playerId)}`);
    history.replaceState(null, '', `#player=${playerId}`);
    renderPlayer();
    if (state.view === 'players') renderPlayers();
  } catch (error) {
    toast('Could not open player', error.message);
  }
}

function moveItem(move) {
  const level = VERDICT_LEVEL[move.verdict];
  const subject = move.subject ? ` ${move.kind === 'jump' ? year(move.subject) : move.subject}` : '';
  return h(
    'li',
    { class: `level-${level}` },
    h('span', { class: 't', title: fmtFull.format(new Date(move.at)) }, fmtTime.format(new Date(move.at))),
    h('span', { class: 'node', 'aria-hidden': 'true' }),
    h(
      'span',
      { class: 'what' },
      h('span', { class: 'msg' }, `${MOVE_LABEL[move.kind] ?? move.kind}${subject} `, move.verdict === 'ok' ? null : tag(move.verdict, `level-${level}`)),
      move.findings.map((finding) => h('span', { class: 'finding' }, h('code', {}, finding.rule), ` ${finding.detail}`)),
      h('span', { class: 'sub' }, tag(year(move.era)), entryLinks({ sessionId: move.sessionId, requestId: move.requestId })),
    ),
  );
}

function renderPlayer() {
  const player = state.player;
  const verdict = {
    blocked: `The referee refused ${plural(player.rejected, 'move')}: this run tried something no click in the game can do. Its state stayed at the last legal move.`,
    suspicious: `${plural(player.suspicious, 'move')} flagged as unlikely. A human could still do it: read the trace before judging.`,
    clean: 'Every move was legal.',
  }[player.trust];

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
      h('ol', { class: 'timeline moves', 'aria-label': 'Moves, oldest first' }, player.trace.map(moveItem)),
    ),
  );
  $('#detail-title').focus();
}

links.openPlayer = openPlayer;

// ---------- Wiring ----------

$('#trust-filter').addEventListener('change', (event) => {
  state.trust = event.target.value;
  void reloadView(); // reports its own failure in a toast
});

register({
  view: 'players',
  filters: '#player-filters',
  async refresh() {
    state.anticheat = await api(`/anticheat?${query({ hours: state.hours })}`);
  },
  load: loadPlayers,
  update: loadPlayers,
  metrics: (metric) => (state.anticheat ? [metric(state.anticheat.blocked, 'cheaters blocked', state.anticheat.blocked ? 'alert' : '')] : []),
  onEntry({ entry }) {
    const playerId = entry.context?.playerId;
    if (entry.component !== 'backend.anticheat' || typeof playerId !== 'string') return;
    const refused = entry.context.verdict === 'rejected';
    toast(`${refused ? 'Cheat refused' : 'Suspicious move'} · ${playerId}`, short(String(entry.context.detail ?? entry.message)), refused ? 'error' : 'warn', () => openPlayer(playerId));
  },
  hash: { player: openPlayer },
});
