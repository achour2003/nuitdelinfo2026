import { describe, expect, it, vi } from 'vitest';
import { HISTORY_FRAMES, collideBox, createGame, rewind, step, togglePause, type BreakoutInput } from './breakoutEngine';

const idle: BreakoutInput = { left: false, right: false, launch: false, rewind: false };
const DT = 1 / 60;

describe('Casse-Temps engine', () => {
  it('builds a wall of obsolete tech with golden fragment bricks', () => {
    const s = createGame();
    expect(s.bricks).toHaveLength(40);
    const gold = s.bricks.filter((b) => b.kind === 'fragment');
    expect(gold.length).toBe(s.fragmentsNeeded + 1);
    expect(s.bricks.some((b) => b.label === 'Disquette')).toBe(true);
  });

  it('assist mode widens the paddle and slows the ball', () => {
    const normal = createGame();
    const assist = createGame({ assist: true });
    expect(assist.paddle.w).toBeGreaterThan(normal.paddle.w);
    expect(assist.speed).toBeLessThan(normal.speed);
  });

  it('keeps the ball on the paddle until launch', () => {
    const s = createGame();
    step(s, { ...idle, right: true }, DT);
    expect(s.status).toBe('ready');
    expect(s.ball.x).toBeCloseTo(s.paddle.x + s.paddle.w / 2);
    step(s, { ...idle, launch: true }, DT);
    expect(s.status).toBe('playing');
    expect(s.ball.vy).toBeLessThan(0);
  });

  it('clamps the paddle inside the field and follows the pointer', () => {
    const s = createGame();
    for (let i = 0; i < 200; i++) step(s, { ...idle, left: true }, DT);
    expect(s.paddle.x).toBe(0);
    step(s, { ...idle, pointerX: 10_000 }, DT);
    expect(s.paddle.x).toBe(s.width - s.paddle.w);
  });

  it('reflects a ball off a box', () => {
    const ball = { x: 50, y: 95, vx: 0, vy: 100, r: 7 };
    expect(collideBox(ball, { x: 0, y: 100, w: 100, h: 20 })).toBe(true);
    expect(ball.vy).toBeLessThan(0);
    const far = { x: 500, y: 500, vx: 1, vy: 1, r: 7 };
    expect(collideBox(far, { x: 0, y: 0, w: 10, h: 10 })).toBe(false);
  });

  it('breaks obsolete bricks and scores', () => {
    const s = createGame();
    const target = s.bricks.find((b) => b.kind === 'obsolete' && b.hp === 1)!;
    s.status = 'playing';
    s.ball = { x: target.x + target.w / 2, y: target.y + target.h + 6, vx: 0, vy: -300, r: 7 };
    step(s, idle, DT);
    expect(target.alive).toBe(false);
    expect(s.score).toBe(10);
    expect(s.lastEvent).toContain(target.label);
  });

  it('frees a fragment that must be caught with the paddle', () => {
    const s = createGame();
    const gold = s.bricks.find((b) => b.kind === 'fragment')!;
    s.status = 'playing';
    s.ball = { x: gold.x + gold.w / 2, y: gold.y + gold.h + 6, vx: 0, vy: -300, r: 7 };
    step(s, idle, DT);
    expect(s.fragments).toHaveLength(1);
    // park the ball safely and put the paddle under the fragment
    s.ball = { x: 20, y: 200, vx: 0, vy: 0, r: 7 };
    for (let i = 0; i < 400 && s.collected === 0; i++) step(s, { ...idle, pointerX: s.fragments[0]?.x ?? 0 }, DT);
    expect(s.collected).toBe(1);
  });

  it('sends a missed fragment back into the wall', () => {
    const s = createGame();
    const gold = s.bricks.find((b) => b.kind === 'fragment')!;
    gold.alive = false;
    s.status = 'playing';
    s.ball = { x: 20, y: 200, vx: 0, vy: 0, r: 7 };
    s.fragments = [{ x: 5, y: s.height - 1, vy: 600, size: 14 }];
    s.paddle.x = s.width - s.paddle.w;
    step(s, idle, DT);
    step(s, idle, DT);
    expect(s.fragments).toHaveLength(0);
    expect(gold.alive).toBe(true);
  });

  it('wins when enough fragments are collected', () => {
    const s = createGame();
    s.status = 'playing';
    s.ball = { x: 20, y: 200, vx: 0, vy: 0, r: 7 };
    s.collected = s.fragmentsNeeded;
    step(s, idle, DT);
    expect(s.status).toBe('won');
    expect(step(s, { ...idle, launch: true }, DT).status).toBe('won');
  });

  it('loses a life when the ball falls, then the game', () => {
    const s = createGame();
    s.lives = 2;
    s.status = 'playing';
    s.ball = { x: 300, y: s.height + 20, vx: 0, vy: 100, r: 7 };
    step(s, idle, DT);
    expect(s.lives).toBe(1);
    expect(s.status).toBe('ready');
    s.status = 'playing';
    s.ball = { x: 300, y: s.height + 20, vx: 0, vy: 100, r: 7 };
    step(s, idle, DT);
    expect(s.status).toBe('lost');
  });

  it('rewinds the ball 1.5 s back in time, limited charges', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const s = createGame();
    step(s, { ...idle, launch: true }, DT);
    const start = { ...s.ball };
    for (let i = 0; i < 30; i++) step(s, idle, DT);
    expect(s.history.length).toBe(30);
    step(s, { ...idle, rewind: true }, DT);
    expect(s.ball.x).toBeCloseTo(start.x);
    expect(s.ball.y).toBeCloseTo(start.y);
    expect(s.rewindsLeft).toBe(1);
    expect(rewind(s)).toBe(false); // history was consumed
    for (let i = 0; i < HISTORY_FRAMES + 20; i++) step(s, idle, DT);
    expect(s.history.length).toBeLessThanOrEqual(HISTORY_FRAMES);
    vi.restoreAllMocks();
  });

  it('pauses and resumes', () => {
    const s = createGame();
    s.status = 'playing';
    togglePause(s);
    expect(s.status).toBe('paused');
    const y = s.ball.y;
    step(s, idle, DT);
    expect(s.ball.y).toBe(y);
    togglePause(s);
    expect(s.status).toBe('playing');
  });
});

describe('Casse-Temps juice', () => {
  it('emits visual effects and rewards combos', async () => {
    const { rowColor, ROW_COLORS } = await import('./breakoutEngine');
    expect(ROW_COLORS).toContain(rowColor(48));
    const s = createGame();
    const bricks = s.bricks.filter((b) => b.kind === 'obsolete' && b.hp === 1).slice(0, 2);
    s.status = 'playing';
    for (const target of bricks) {
      s.ball = { x: target.x + target.w / 2, y: target.y + target.h + 6, vx: 0, vy: -300, r: 7 };
      step(s, idle, DT);
    }
    expect(s.combo).toBe(2);
    expect(s.score).toBe(10 + 20);
    expect(s.effects.filter((e) => e.kind === 'break')).toHaveLength(2);
  });
});
