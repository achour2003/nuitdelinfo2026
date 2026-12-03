/**
 * "Casse-Temps" — our breakout twist (défi C).
 *  - Bricks are OBSOLETE TECH from the museum (fax, floppy, VHS…).
 *  - Golden bricks hide fragments of the Chrono Coil: break them, then CATCH the
 *    falling fragment with your paddle. Collect 3 fragments to repair the prototype.
 *    A missed fragment slips back in time: it becomes a golden brick again.
 *  - The paddle IS the time prototype: press R to rewind the ball 1.5 s (2 charges).
 * Pure logic, no DOM: fully unit-tested.
 */

export type BrickKind = 'obsolete' | 'fragment';

export interface Brick {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  year: number;
  kind: BrickKind;
  hp: number;
  alive: boolean;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export interface Fragment {
  x: number;
  y: number;
  vy: number;
  size: number;
}

export type Status = 'ready' | 'playing' | 'paused' | 'won' | 'lost';

export interface Effect {
  kind: 'break' | 'fragment' | 'catch' | 'lost';
  x: number;
  y: number;
  color: string;
}

export interface BreakoutState {
  width: number;
  height: number;
  paddle: { x: number; y: number; w: number; h: number; speed: number };
  ball: Ball;
  bricks: Brick[];
  fragments: Fragment[];
  collected: number;
  fragmentsNeeded: number;
  lives: number;
  score: number;
  status: Status;
  history: Ball[];
  rewindsLeft: number;
  speed: number;
  /** Last notable event, for the screen-reader live region. */
  lastEvent: string;
  /** Visual events for the renderer (drained each frame). */
  effects: Effect[];
  combo: number;
}

export interface BreakoutInput {
  left: boolean;
  right: boolean;
  /** Absolute paddle center from mouse/touch, if any. */
  pointerX?: number;
  launch: boolean;
  rewind: boolean;
}

export const OBSOLETE_TECH: { label: string; year: number }[] = [
  { label: 'Fax', year: 1980 },
  { label: 'Disquette', year: 1987 },
  { label: 'VHS', year: 1985 },
  { label: 'Minitel', year: 1982 },
  { label: 'Bipeur', year: 1990 },
  { label: 'Modem 56k', year: 1998 },
  { label: 'CD-ROM', year: 1995 },
  { label: 'Baladeur', year: 1989 },
  { label: 'MiniDisc', year: 1992 },
  { label: 'Répondeur', year: 1988 },
  { label: 'Cabine tél.', year: 1985 },
  { label: 'Pellicule', year: 1990 },
  { label: 'Tél. à clapet', year: 2004 },
  { label: 'GPS en boîte', year: 2005 },
  { label: 'Lecteur MP3', year: 2001 },
];

export const ROW_COLORS = ['#ff4fa3', '#ff8a3d', '#ffe066', '#5ef2e0', '#7aa2ff', '#b67aff'];

export function rowColor(y: number): string {
  return ROW_COLORS[Math.max(0, Math.floor((y - 48) / 28)) % ROW_COLORS.length];
}

export const HISTORY_FRAMES = 90; // ≈ 1.5 s at 60 fps
const FRAGMENT_SPEED = 120;

export interface CreateOptions {
  width?: number;
  height?: number;
  assist?: boolean;
  rows?: number;
  cols?: number;
  fragmentsNeeded?: number;
}

export function createGame(opts: CreateOptions = {}): BreakoutState {
  const width = opts.width ?? 640;
  const height = opts.height ?? 420;
  const rows = opts.rows ?? 5;
  const cols = opts.cols ?? 8;
  const assist = opts.assist ?? false;
  const fragmentsNeeded = opts.fragmentsNeeded ?? 3;
  const margin = 16;
  const gap = 6;
  const top = 48;
  const bw = (width - margin * 2 - gap * (cols - 1)) / cols;
  const bh = 22;
  const bricks: Brick[] = [];
  // Golden fragment bricks: deterministic positions, spread across the wall.
  const fragmentSlots = new Set<number>();
  const total = rows * cols;
  const goldCount = fragmentsNeeded + 1; // one spare
  for (let i = 0; i < goldCount; i++) fragmentSlots.add(Math.floor(((i + 0.5) * total) / goldCount));
  let id = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tech = OBSOLETE_TECH[(r * cols + c) % OBSOLETE_TECH.length];
      const isFragment = fragmentSlots.has(id);
      bricks.push({
        id,
        x: margin + c * (bw + gap),
        y: top + r * (bh + gap),
        w: bw,
        h: bh,
        label: isFragment ? 'Fragment' : tech.label,
        year: tech.year,
        kind: isFragment ? 'fragment' : 'obsolete',
        hp: isFragment ? 1 : r === 0 ? 2 : 1,
        alive: true,
      });
      id++;
    }
  }
  const paddleW = assist ? 150 : 100;
  const paddle = { x: width / 2 - paddleW / 2, y: height - 28, w: paddleW, h: 12, speed: 460 };
  const speed = assist ? 230 : 320;
  return {
    width,
    height,
    paddle,
    ball: restingBall(paddle),
    bricks,
    fragments: [],
    collected: 0,
    fragmentsNeeded,
    lives: 3,
    score: 0,
    status: 'ready',
    history: [],
    rewindsLeft: 2,
    speed,
    lastEvent: 'Prêt. Espace pour lancer la balle.',
    effects: [],
    combo: 0,
  };
}

function restingBall(paddle: BreakoutState['paddle']): Ball {
  return { x: paddle.x + paddle.w / 2, y: paddle.y - 8, vx: 0, vy: 0, r: 7 };
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Reflect a ball off an axis-aligned box. Returns true on hit. */
export function collideBox(ball: Ball, box: { x: number; y: number; w: number; h: number }): boolean {
  const nearestX = clamp(ball.x, box.x, box.x + box.w);
  const nearestY = clamp(ball.y, box.y, box.y + box.h);
  const dx = ball.x - nearestX;
  const dy = ball.y - nearestY;
  if (dx * dx + dy * dy > ball.r * ball.r) return false;
  const overlapX = Math.min(ball.x + ball.r - box.x, box.x + box.w - (ball.x - ball.r));
  const overlapY = Math.min(ball.y + ball.r - box.y, box.y + box.h - (ball.y - ball.r));
  if (overlapX < overlapY) {
    ball.vx = ball.x < box.x + box.w / 2 ? -Math.abs(ball.vx) : Math.abs(ball.vx);
  } else {
    ball.vy = ball.y < box.y + box.h / 2 ? -Math.abs(ball.vy) : Math.abs(ball.vy);
  }
  return true;
}

function launch(state: BreakoutState): void {
  const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.6;
  state.ball.vx = Math.cos(angle) * state.speed;
  state.ball.vy = Math.sin(angle) * state.speed;
  state.status = 'playing';
  state.lastEvent = 'Balle lancée.';
}

function movePaddle(state: BreakoutState, input: BreakoutInput, dt: number): void {
  const p = state.paddle;
  if (input.pointerX !== undefined) p.x = input.pointerX - p.w / 2;
  if (input.left) p.x -= p.speed * dt;
  if (input.right) p.x += p.speed * dt;
  p.x = clamp(p.x, 0, state.width - p.w);
}

function bouncePaddle(state: BreakoutState): void {
  const b = state.ball;
  const p = state.paddle;
  if (b.vy <= 0) return;
  if (b.y + b.r < p.y || b.y - b.r > p.y + p.h) return;
  if (b.x < p.x - b.r || b.x > p.x + p.w + b.r) return;
  // Angle depends on where the ball hits the paddle: classic, readable control.
  const hit = clamp((b.x - (p.x + p.w / 2)) / (p.w / 2), -1, 1);
  const angle = -Math.PI / 2 + hit * (Math.PI / 3);
  const speed = Math.hypot(b.vx, b.vy) || state.speed;
  b.vx = Math.cos(angle) * speed;
  b.vy = Math.sin(angle) * speed;
  b.y = p.y - b.r - 0.01;
  state.combo = 0;
}

function hitBricks(state: BreakoutState): void {
  for (const brick of state.bricks) {
    if (!brick.alive || !collideBox(state.ball, brick)) continue;
    brick.hp -= 1;
    if (brick.hp <= 0) {
      brick.alive = false;
      state.combo += 1;
      state.effects.push({ kind: brick.kind === 'fragment' ? 'fragment' : 'break', x: brick.x + brick.w / 2, y: brick.y + brick.h / 2, color: brick.kind === 'fragment' ? '#ffd700' : rowColor(brick.y) });
      if (brick.kind === 'fragment') {
        state.fragments.push({ x: brick.x + brick.w / 2, y: brick.y + brick.h, vy: FRAGMENT_SPEED, size: 14 });
        state.score += 50;
        state.lastEvent = 'Fragment libéré ! Attrape-le avec la raquette.';
      } else {
        state.score += 10 * Math.min(state.combo, 5);
        state.lastEvent = `${brick.label} (${brick.year}) envoyé au musée.`;
      }
    }
    break; // one brick per frame keeps the physics stable
  }
}

function updateFragments(state: BreakoutState, dt: number): void {
  const p = state.paddle;
  const remaining: Fragment[] = [];
  for (const f of state.fragments) {
    f.y += f.vy * dt;
    const caught = f.y + f.size / 2 >= p.y && f.y - f.size / 2 <= p.y + p.h && f.x >= p.x && f.x <= p.x + p.w;
    if (caught) {
      state.effects.push({ kind: 'catch', x: f.x, y: p.y, color: '#ffd700' });
      state.collected += 1;
      state.score += 100;
      state.lastEvent = `Fragment récupéré : ${state.collected}/${state.fragmentsNeeded}.`;
    } else if (f.y - f.size > state.height) {
      // Missed: the fragment slips back in time and reappears as a golden brick.
      const brick = state.bricks.find((b) => !b.alive && b.kind === 'fragment');
      if (brick) {
        brick.alive = true;
        brick.hp = 1;
      }
      state.lastEvent = 'Fragment perdu… il retourne dans le mur !';
    } else {
      remaining.push(f);
    }
  }
  state.fragments = remaining;
}

export function rewind(state: BreakoutState): boolean {
  if (state.rewindsLeft <= 0 || state.history.length === 0 || state.status !== 'playing') return false;
  state.ball = { ...state.history[0] };
  state.history = [];
  state.rewindsLeft -= 1;
  state.lastEvent = `Retour dans le temps ! Il reste ${state.rewindsLeft} recharge(s).`;
  return true;
}

function loseBall(state: BreakoutState): void {
  state.effects.push({ kind: 'lost', x: state.ball.x, y: state.height - 4, color: '#ff4040' });
  state.lives -= 1;
  state.history = [];
  state.fragments = [];
  if (state.lives <= 0) {
    state.status = 'lost';
    state.lastEvent = 'Plus de vies. Le composant reste coincé dans le passé…';
    return;
  }
  state.status = 'ready';
  state.ball = restingBall(state.paddle);
  state.lastEvent = `Balle perdue. Vies restantes : ${state.lives}. Astuce : R pour remonter le temps.`;
}

export function togglePause(state: BreakoutState): void {
  if (state.status === 'playing') {
    state.status = 'paused';
    state.lastEvent = 'Pause.';
  } else if (state.status === 'paused') {
    state.status = 'playing';
    state.lastEvent = 'Reprise.';
  }
}

/** Advance the simulation by dt seconds. Mutates and returns the state. */
export function step(state: BreakoutState, input: BreakoutInput, dt: number): BreakoutState {
  if (state.status === 'won' || state.status === 'lost' || state.status === 'paused') return state;
  dt = Math.min(dt, 1 / 30); // never tunnel through bricks after a lag spike
  movePaddle(state, input, dt);

  if (state.status === 'ready') {
    state.ball = restingBall(state.paddle);
    if (input.launch) launch(state);
    return state;
  }

  if (input.rewind && rewind(state)) return state;

  state.history.push({ ...state.ball });
  if (state.history.length > HISTORY_FRAMES) state.history.shift();

  const b = state.ball;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.x - b.r < 0) {
    b.x = b.r;
    b.vx = Math.abs(b.vx);
  } else if (b.x + b.r > state.width) {
    b.x = state.width - b.r;
    b.vx = -Math.abs(b.vx);
  }
  if (b.y - b.r < 0) {
    b.y = b.r;
    b.vy = Math.abs(b.vy);
  }

  bouncePaddle(state);
  hitBricks(state);
  updateFragments(state, dt);

  if (state.collected >= state.fragmentsNeeded) {
    state.status = 'won';
    state.lastEvent = 'Composant réparé ! Victoire !';
    return state;
  }
  if (b.y - b.r > state.height) loseBall(state);
  return state;
}
