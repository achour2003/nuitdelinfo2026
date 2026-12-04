import {
  BREAKOUT,
  ERA_IDS,
  ERA_RULES,
  MIN_HUMAN_MS,
  REQUIRED_DISCOVERIES,
  type EraId,
} from '../../../shared/catalog';
import type { Finding, MoveKind, ProgressSnapshot, ScoreSubmission, Verdict } from '../../../shared/types';

/**
 * The anti-cheat referee. Pure functions, no I/O.
 *
 * The browser owns the game (frontend/src/game/progress.ts) and syncs a snapshot of its state.
 * The referee replays every snapshot against the rules of that same reducer and against
 * what it has already seen of this run, then says which moves were legal.
 *
 * - rejected: no click sequence in the real game can produce it (devtools, edited localStorage,
 *   forged request). The server keeps the last legal state.
 * - suspicious: possible, but unlikely enough to look at (too fast, a skipped era, a lost save).
 *   Accepted and flagged, never punished on its own.
 */

export interface CheatRule {
  id: string;
  verdict: Exclude<Verdict, 'ok'>;
  /** What the rule protects, in words the admin can repeat to the jury. */
  explain: string;
}

export const CHEAT_RULES = {
  unknownId: { id: 'unknown-id', verdict: 'rejected', explain: 'An exhibit or component id that does not exist in the game.' },
  futureExhibit: { id: 'future-exhibit', verdict: 'rejected', explain: 'An exhibit discovered in an era the player has not reached yet.' },
  componentAhead: { id: 'component-ahead', verdict: 'rejected', explain: 'A repair component from an era the player has not reached yet.' },
  jumpWithoutComponent: { id: 'jump-without-component', verdict: 'rejected', explain: 'A time jump without the component of the era left behind.' },
  puzzleWithoutDiscoveries: { id: 'puzzle-without-discoveries', verdict: 'rejected', explain: `A component earned before inspecting ${REQUIRED_DISCOVERIES} exhibits of its era: the time machine refuses the puzzle before that.` },
  impossibleScore: { id: 'impossible-score', verdict: 'rejected', explain: 'A Casse-Temps score the engine cannot produce (every point source is a multiple of 10, and the wall has a maximum).' },
  winScoreTooLow: { id: 'win-score-too-low', verdict: 'rejected', explain: `A win needs ${BREAKOUT.fragmentsNeeded} golden bricks broken and ${BREAKOUT.fragmentsNeeded} fragments caught, so at least ${BREAKOUT.fragmentsNeeded * (BREAKOUT.fragmentBreakPoints + BREAKOUT.fragmentCatchPoints)} points.` },
  wrongGame: { id: 'wrong-game', verdict: 'rejected', explain: 'A Casse-Temps score for an era whose puzzle is a quiz.' },
  tooFast: { id: 'too-fast', verdict: 'suspicious', explain: 'Progress faster than the fastest plausible human (time to open each exhibit, solve each puzzle, watch each jump).' },
  eraSkip: { id: 'era-skip', verdict: 'suspicious', explain: 'Two or more eras in one update. Possible if several saves were lost on the network, otherwise a shortcut.' },
  rollback: { id: 'rollback', verdict: 'suspicious', explain: 'Components or discoveries disappeared without a restart: an old save replayed, or two tabs fighting.' },
  noHistory: { id: 'no-history', verdict: 'suspicious', explain: 'First contact with a run that is already advanced: the referee never saw it start, so its past cannot be checked.' },
  winNotSeen: { id: 'win-not-seen', verdict: 'suspicious', explain: 'The Casse-Temps component was claimed but the server never received the winning score.' },
  wrongEra: { id: 'wrong-era', verdict: 'suspicious', explain: 'A Casse-Temps round played in an era the player is not in.' },
} as const satisfies Record<string, CheatRule>;

export const MAX_BREAKOUT_SCORE =
  (BREAKOUT.bricks - BREAKOUT.fragmentBricks) * BREAKOUT.maxBrickPoints +
  BREAKOUT.maxFragmentBreaks * BREAKOUT.fragmentBreakPoints +
  (BREAKOUT.fragmentsNeeded + 1) * BREAKOUT.fragmentCatchPoints;

export const MIN_WINNING_SCORE = BREAKOUT.fragmentsNeeded * (BREAKOUT.fragmentBreakPoints + BREAKOUT.fragmentCatchPoints);

/** What the server believes about a run: only ever a state the real game can reach. */
export interface RunState {
  playerId: string;
  eraIndex: number;
  discovered: string[];
  components: string[];
  aiEnabled: boolean;
  /** Eras whose Casse-Temps win the server received. */
  wins: EraId[];
  verified: boolean;
  firstSeen: string;
  lastSeen: string;
  finishedAt?: string;
}

export interface DraftMove {
  kind: MoveKind;
  era: EraId;
  subject?: string;
  verdict: Verdict;
  findings: Finding[];
}

export interface Judgement {
  verdict: Verdict;
  findings: Finding[];
  moves: DraftMove[];
  /** The state to store: the new one if accepted, the previous one if rejected. */
  next: RunState;
}

// ---------- catalog lookups ----------

const ERA_OF_EXHIBIT = new Map(ERA_RULES.flatMap((era, index) => era.exhibits.map((id) => [id, index] as const)));
const ERA_OF_COMPONENT = new Map(ERA_RULES.map((era, index) => [era.component.id, index] as const));

export const eraIndexOf = (era: EraId): number => ERA_IDS.indexOf(era);
const eraId = (index: number): EraId => ERA_IDS[Math.max(0, Math.min(ERA_IDS.length - 1, index))];
const unique = (ids: readonly string[]) => [...new Set(ids)];
const discoveredIn = (discovered: readonly string[], index: number) =>
  ERA_RULES[index].exhibits.filter((id) => discovered.includes(id)).length;

export function isFinished(components: readonly string[]): boolean {
  return ERA_RULES.every((era) => components.includes(era.component.id));
}

export function freshRun(playerId: string, at: string, verified: boolean): RunState {
  return { playerId, eraIndex: 0, discovered: [], components: [], aiEnabled: true, wins: [], verified, firstSeen: at, lastSeen: at };
}

/** Least time a human needs to reach this state from a new game. */
export function minimumHumanMs(state: Pick<RunState, 'eraIndex' | 'discovered' | 'components'>): number {
  const puzzles = state.components.reduce((ms, id) => {
    const index = ERA_OF_COMPONENT.get(id);
    return index === undefined ? ms : ms + MIN_HUMAN_MS[ERA_RULES[index].puzzle];
  }, 0);
  return state.discovered.length * MIN_HUMAN_MS.discovery + puzzles + state.eraIndex * MIN_HUMAN_MS.jump;
}

const seconds = (ms: number) => `${Math.round(ms / 100) / 10} s`;

// ---------- findings collector ----------

class Findings {
  readonly list: (Finding & { ref?: string })[] = [];

  add(rule: CheatRule, detail: string, ref?: string) {
    this.list.push({ rule: rule.id, verdict: rule.verdict, detail, ref });
  }

  /** Once a move is refused, the unlikely-but-possible flags on it are noise: keep only the reasons it was refused. */
  keepDecisive() {
    if (this.verdict !== 'rejected') return;
    const decisive = this.list.filter((f) => f.verdict === 'rejected');
    this.list.splice(0, this.list.length, ...decisive);
  }

  get verdict(): Verdict {
    if (this.list.some((f) => f.verdict === 'rejected')) return 'rejected';
    return this.list.length ? 'suspicious' : 'ok';
  }

  /** Hangs each finding on the move it is about; leftovers go on the last move. */
  attach(moves: Omit<DraftMove, 'verdict' | 'findings'>[], fallback: Omit<DraftMove, 'verdict' | 'findings'>): DraftMove[] {
    const drafts: DraftMove[] = moves.map((m) => ({ ...m, verdict: 'ok', findings: [] }));
    for (const { ref, ...finding } of this.list) {
      let target = drafts.find((m) => ref !== undefined && `${m.kind}:${m.subject ?? ''}` === ref) ?? drafts.at(-1);
      if (!target) {
        target = { ...fallback, verdict: 'ok', findings: [] };
        drafts.push(target);
      }
      target.findings.push(finding);
    }
    // A refused update is applied as a whole or not at all: all its moves are refused.
    const refused = this.verdict === 'rejected';
    for (const move of drafts) {
      if (refused) move.verdict = 'rejected';
      else if (move.findings.length) move.verdict = 'suspicious';
    }
    return drafts;
  }
}

// ---------- snapshots (POST /progress) ----------

/** Rules every reachable state obeys, whatever the history: these are the hard, rejecting checks. */
function checkInvariants(eraIndex: number, discovered: string[], components: string[], found: Findings) {
  const era = ERA_IDS[eraIndex];
  const unknown = [...discovered.filter((id) => !ERA_OF_EXHIBIT.has(id)), ...components.filter((id) => !ERA_OF_COMPONENT.has(id))];
  if (unknown.length) found.add(CHEAT_RULES.unknownId, `Unknown id(s): ${unknown.join(', ')}.`);

  for (const id of discovered) {
    const index = ERA_OF_EXHIBIT.get(id);
    if (index !== undefined && index > eraIndex) {
      found.add(CHEAT_RULES.futureExhibit, `"${id}" belongs to ${ERA_IDS[index]}, the player is in ${era}.`, `discover:${id}`);
    }
  }

  const missing = ERA_RULES.slice(0, eraIndex).filter((rules) => !components.includes(rules.component.id));
  if (missing.length) {
    const what = missing.map((rules) => `${rules.component.id} (${rules.id})`).join(', ');
    found.add(CHEAT_RULES.jumpWithoutComponent, `In ${era} without ${what}.`, `jump:${era}`);
  }

  for (let index = 0; index < ERA_RULES.length; index++) {
    const { component } = ERA_RULES[index];
    const has = components.includes(component.id);
    if (has && index > eraIndex) {
      found.add(CHEAT_RULES.componentAhead, `${component.id} comes from ${ERA_IDS[index]}, the player is in ${era}.`, `earn:${component.id}`);
    }
    const seen = discoveredIn(discovered, index);
    if (has && index <= eraIndex && seen < REQUIRED_DISCOVERIES) {
      found.add(
        CHEAT_RULES.puzzleWithoutDiscoveries,
        `${component.id} earned with ${seen}/${REQUIRED_DISCOVERIES} exhibits of ${ERA_IDS[index]} inspected.`,
        `earn:${component.id}`,
      );
    }
  }
}

export function judgeSnapshot(prev: RunState | undefined, playerId: string, snapshot: ProgressSnapshot, now: Date): Judgement {
  const at = now.toISOString();
  const eraIndex = eraIndexOf(snapshot.currentEra);
  const discovered = unique(snapshot.discovered);
  const components = unique(snapshot.componentsEarned);
  const aiEnabled = snapshot.aiEnabled ?? prev?.aiEnabled ?? true;
  const found = new Findings();
  checkInvariants(eraIndex, discovered, components, found);

  const isNewGame = eraIndex === 0 && discovered.length === 0 && components.length === 0;
  const era = snapshot.currentEra;
  const fallback = { kind: 'update' as const, era };
  let moves: Omit<DraftMove, 'verdict' | 'findings'>[] = [];
  let base: RunState;

  if (!prev || (isNewGame && (prev.discovered.length || prev.components.length || prev.eraIndex))) {
    // First contact, or the player pressed "restart": a new run begins here.
    base = freshRun(playerId, at, isNewGame);
    if (isNewGame) {
      moves.push({ kind: prev ? 'reset' : 'start', era });
    } else {
      found.add(CHEAT_RULES.noHistory, `First seen already in ${era} with ${discovered.length} exhibit(s) and ${components.length} component(s).`);
      moves.push({ kind: 'resume', era, subject: `${discovered.length} exhibits, ${components.length} components` });
    }
  } else {
    base = prev;
    moves = diffMoves(prev, eraIndex, discovered, components, found);
    if (aiEnabled !== prev.aiEnabled) moves.push({ kind: 'settings', era, subject: aiEnabled ? 'AI on' : 'AI off' });
  }

  const candidate: RunState = {
    ...base,
    eraIndex,
    discovered,
    components,
    aiEnabled,
    lastSeen: at,
    wins: base.wins,
    finishedAt: base.finishedAt ?? (isFinished(components) ? at : undefined),
  };
  if (candidate.finishedAt && !base.finishedAt) moves.push({ kind: 'finish', era, subject: 'Back to 2046' });

  if (candidate.verified && !isNewGame && moves.length) {
    const needed = minimumHumanMs(candidate);
    const elapsed = now.getTime() - new Date(candidate.firstSeen).getTime();
    // The frontend syncs 1.5 s after its last change: allow one sync of slack.
    if (needed > elapsed + 2_000) {
      found.add(CHEAT_RULES.tooFast, `Reached ${era} with ${components.length} component(s) in ${seconds(elapsed)}; a human needs at least ${seconds(needed)}.`);
    }
  }

  found.keepDecisive();
  const verdict = found.verdict;
  const judged = found.attach(moves, fallback);
  const next = verdict === 'rejected' ? { ...(prev ?? freshRun(playerId, at, false)), lastSeen: at } : candidate;
  return { verdict, findings: found.list.map(({ ref: _ref, ...f }) => f), moves: judged, next };
}

function diffMoves(prev: RunState, eraIndex: number, discovered: string[], components: string[], found: Findings) {
  const moves: Omit<DraftMove, 'verdict' | 'findings'>[] = [];
  const lostDiscoveries = prev.discovered.filter((id) => !discovered.includes(id));
  const lostComponents = prev.components.filter((id) => !components.includes(id));
  if (lostDiscoveries.length || lostComponents.length || eraIndex < prev.eraIndex) {
    const lost = [...lostComponents, ...lostDiscoveries];
    const subject = eraIndex < prev.eraIndex ? `${ERA_IDS[prev.eraIndex]} → ${ERA_IDS[eraIndex]}` : `${lost.length} item(s) lost`;
    moves.push({ kind: 'rollback', era: eraId(eraIndex), subject });
    found.add(CHEAT_RULES.rollback, `Went from ${ERA_IDS[prev.eraIndex]} to ${ERA_IDS[eraIndex]}${lost.length ? `, lost ${lost.join(', ')}` : ''}.`, `rollback:${subject}`);
  }

  for (const id of discovered.filter((x) => !prev.discovered.includes(x))) {
    moves.push({ kind: 'discover', era: eraId(ERA_OF_EXHIBIT.get(id) ?? eraIndex), subject: id });
  }
  for (const id of components.filter((x) => !prev.components.includes(x))) {
    const index = ERA_OF_COMPONENT.get(id);
    moves.push({ kind: 'earn', era: eraId(index ?? eraIndex), subject: id });
    if (index !== undefined && ERA_RULES[index].puzzle === 'breakout' && !prev.wins.includes(ERA_IDS[index])) {
      found.add(CHEAT_RULES.winNotSeen, `${id} claimed, but no winning Casse-Temps score for ${ERA_IDS[index]} reached the server.`, `earn:${id}`);
    }
  }
  for (let index = prev.eraIndex + 1; index <= eraIndex; index++) {
    moves.push({ kind: 'jump', era: ERA_IDS[index], subject: ERA_IDS[index] });
  }
  if (eraIndex - prev.eraIndex > 1) {
    found.add(CHEAT_RULES.eraSkip, `Jumped from ${ERA_IDS[prev.eraIndex]} to ${ERA_IDS[eraIndex]} in one update.`, `jump:${ERA_IDS[eraIndex]}`);
  }
  return moves;
}

// ---------- Casse-Temps scores (POST /score) ----------

export function judgeScore(prev: RunState | undefined, playerId: string, score: ScoreSubmission, now: Date): Judgement {
  const at = now.toISOString();
  const index = eraIndexOf(score.era);
  const rules = ERA_RULES[index];
  const found = new Findings();

  if (rules.puzzle !== 'breakout') found.add(CHEAT_RULES.wrongGame, `${score.era} is solved with a quiz, not Casse-Temps.`);
  if (score.score % 10 !== 0) found.add(CHEAT_RULES.impossibleScore, `${score.score} is not a multiple of 10.`);
  if (score.score > MAX_BREAKOUT_SCORE) found.add(CHEAT_RULES.impossibleScore, `${score.score} is above the wall's maximum of ${MAX_BREAKOUT_SCORE}.`);
  if (score.won && score.score < MIN_WINNING_SCORE) {
    found.add(CHEAT_RULES.winScoreTooLow, `Won with ${score.score} points; a win is worth at least ${MIN_WINNING_SCORE}.`);
  }
  if (score.won && score.durationMs !== undefined && score.durationMs < MIN_HUMAN_MS.breakout) {
    found.add(CHEAT_RULES.tooFast, `Won in ${seconds(score.durationMs)}; catching ${BREAKOUT.fragmentsNeeded} falling fragments takes at least ${seconds(MIN_HUMAN_MS.breakout)}.`);
  }
  if (prev && score.won && rules.puzzle === 'breakout') {
    if (prev.eraIndex !== index) found.add(CHEAT_RULES.wrongEra, `Round for ${score.era}, but the player is in ${ERA_IDS[prev.eraIndex]}.`);
    const seen = discoveredIn(prev.discovered, index);
    if (seen < REQUIRED_DISCOVERIES) {
      found.add({ ...CHEAT_RULES.puzzleWithoutDiscoveries, verdict: 'suspicious' }, `Won Casse-Temps with ${seen}/${REQUIRED_DISCOVERIES} exhibits of ${score.era} known to the server.`);
    }
  }

  found.keepDecisive();
  const verdict = found.verdict;
  const subject = `${score.score} pts, ${score.won ? 'won' : 'lost'}`;
  const moves = found.attach([{ kind: 'score', era: score.era, subject }], { kind: 'score', era: score.era, subject });
  const base = prev ?? freshRun(playerId, at, false);
  const wins = score.won && verdict !== 'rejected' && !base.wins.includes(score.era) ? [...base.wins, score.era] : base.wins;
  return { verdict, findings: found.list.map(({ ref: _ref, ...f }) => f), moves, next: { ...base, wins, lastSeen: at } };
}
