import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../lib/useReducedMotion';
import { createGame, step, togglePause, type BreakoutInput, type BreakoutState } from './breakoutEngine';

const W = 640;
const H = 420;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}
interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function draw(ctx: CanvasRenderingContext2D, s: BreakoutState, fx: { sparks: Spark[]; floaters: Floater[]; shake: number; t: number }, reduced: boolean): void {
  ctx.save();
  if (fx.shake > 0 && !reduced) ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a0820');
  g.addColorStop(1, '#1b0f3a');
  ctx.fillStyle = g;
  ctx.fillRect(-10, -10, W + 20, H + 20);
  // Synthwave perspective grid
  ctx.strokeStyle = 'rgba(255,79,163,0.18)';
  ctx.lineWidth = 1;
  const horizon = H * 0.55;
  for (let i = -10; i <= 10; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + i * 20, horizon);
    ctx.lineTo(W / 2 + i * 90, H);
    ctx.stroke();
  }
  for (let k = 0; k < 8; k++) {
    const y = horizon + ((k * 26 + (reduced ? 0 : fx.t * 30)) % (H - horizon));
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const b of s.bricks) {
    if (!b.alive) continue;
    const gold = b.kind === 'fragment';
    const color = gold ? '#ffd23f' : ['#ff4fa3', '#ff8a3d', '#ffe066', '#5ef2e0', '#7aa2ff', '#b67aff'][Math.max(0, Math.floor((b.y - 48) / 28)) % 6];
    ctx.shadowColor = color;
    ctx.shadowBlur = reduced ? 0 : gold ? 18 + Math.sin(fx.t * 6) * 6 : 8;
    const bg = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    bg.addColorStop(0, color);
    bg.addColorStop(1, gold ? '#b8860b' : 'rgba(0,0,0,0.35)');
    ctx.fillStyle = bg;
    roundRect(ctx, b.x, b.y, b.w, b.h, 5);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(b.x + 4, b.y + 3, b.w - 8, 3);
    if (b.hp > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      roundRect(ctx, b.x + 1, b.y + 1, b.w - 2, b.h - 2, 5);
      ctx.stroke();
    }
    ctx.fillStyle = gold ? '#2a1a00' : '#0b0820';
    ctx.font = 'bold 11px "Space Grotesk Variable", system-ui, sans-serif';
    ctx.fillText(gold ? '⚙ FRAGMENT' : b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.w - 6);
  }

  // Rewind trail = the ball's recent past
  if (!reduced) {
    for (let i = 0; i < s.history.length; i += 3) {
      const h = s.history[i];
      ctx.fillStyle = `rgba(94,242,224,${(i / s.history.length) * 0.4})`;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r * (0.3 + (i / s.history.length) * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const f of s.fragments) {
    ctx.shadowColor = '#ffd23f';
    ctx.shadowBlur = reduced ? 0 : 20;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.size / 2 + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#2a1a00';
    ctx.font = 'bold 13px system-ui';
    ctx.fillText('⚙', f.x, f.y + 1);
  }

  // Paddle = the prototype
  const p = s.paddle;
  ctx.shadowColor = '#5ef2e0';
  ctx.shadowBlur = reduced ? 0 : 16;
  const pg = ctx.createLinearGradient(p.x, 0, p.x + p.w, 0);
  pg.addColorStop(0, '#2fd3ff');
  pg.addColorStop(0.5, '#5ef2e0');
  pg.addColorStop(1, '#2fd3ff');
  ctx.fillStyle = pg;
  roundRect(ctx, p.x, p.y, p.w, p.h, 6);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#04121a';
  ctx.font = 'bold 9px system-ui';
  ctx.fillText('PROTOTYPE', p.x + p.w / 2, p.y + p.h / 2 + 1);

  ctx.shadowColor = '#fff';
  ctx.shadowBlur = reduced ? 0 : 14;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(s.ball.x, s.ball.y, s.ball.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  for (const sp of fx.sparks) {
    ctx.globalAlpha = Math.max(0, sp.life);
    ctx.fillStyle = sp.color;
    ctx.fillRect(sp.x, sp.y, 3, 3);
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 16px "Space Grotesk Variable", system-ui';
  for (const f of fx.floaters) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (s.status !== 'playing') {
    ctx.fillStyle = 'rgba(10,8,32,0.72)';
    ctx.fillRect(0, H / 2 - 46, W, 92);
    ctx.textAlign = 'center';
    ctx.fillStyle = s.status === 'won' ? '#ffd23f' : s.status === 'lost' ? '#ff6b6b' : '#ffffff';
    ctx.font = 'bold 26px "Space Grotesk Variable", system-ui';
    const msg =
      s.status === 'ready' ? 'ESPACE POUR LANCER' : s.status === 'paused' ? 'PAUSE' : s.status === 'won' ? 'COMPOSANT RÉCUPÉRÉ !' : 'GAME OVER';
    ctx.fillText(msg, W / 2, H / 2 - 6);
    ctx.font = '14px system-ui';
    ctx.fillStyle = '#cbd5e0';
    const sub =
      s.status === 'ready' ? 'Attrape 3 fragments dorés ⚙ · R : remonter le temps' : s.status === 'lost' ? 'Appuie sur « Rejouer »' : s.status === 'paused' ? 'P pour reprendre' : '';
    ctx.fillText(sub, W / 2, H / 2 + 22);
  }
}

export interface BreakoutHud {
  score: number;
  lives: number;
  collected: number;
  needed: number;
  rewinds: number;
}

export function Breakout({
  onWin,
  onLose,
  onHud,
}: {
  onWin: (score: number) => void;
  onLose: (score: number) => void;
  onHud?: (hud: BreakoutHud) => void;
}) {
  const reducedMotion = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [assist, setAssist] = useState(reducedMotion);
  const [round, setRound] = useState(0);
  const [announce, setAnnounce] = useState('');
  const [status, setStatus] = useState<BreakoutState['status']>('ready');
  const callbacks = useRef({ onWin, onLose, onHud });
  callbacks.current = { onWin, onLose, onHud };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const state = createGame({ width: W, height: H, assist });
    const keys = { left: false, right: false, launch: false, rewind: false };
    const fx = { sparks: [] as Spark[], floaters: [] as Floater[], shake: 0, t: 0 };
    let pointerX: number | undefined;
    let last = performance.now();
    let raf = 0;
    let lastEvent = '';
    let ended = false;
    let hudKey = '';

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'q', 'a'].includes(k)) keys.left = true;
      else if (['arrowright', 'd'].includes(k)) keys.right = true;
      else if (k === ' ' || k === 'arrowup') keys.launch = true;
      else if (k === 'r') keys.rewind = true;
      else if (k === 'p') togglePause(state);
      else return;
      e.preventDefault();
      pointerX = undefined;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'q', 'a'].includes(k)) keys.left = false;
      if (['arrowright', 'd'].includes(k)) keys.right = false;
    };
    const onPointer = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / rect.width) * W;
    };
    const onClick = () => {
      keys.launch = true;
    };
    canvas.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointermove', onPointer);
    canvas.addEventListener('pointerdown', onClick);
    canvas.focus();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      fx.t += dt;
      step(state, { ...keys, pointerX } as BreakoutInput, dt);
      keys.launch = false;
      keys.rewind = false;

      for (const e of state.effects) {
        const n = reducedMotion ? 4 : e.kind === 'fragment' ? 40 : e.kind === 'catch' ? 30 : 14;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 40 + Math.random() * (e.kind === 'fragment' ? 260 : 160);
          fx.sparks.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color: e.color });
        }
        if (e.kind === 'fragment' || e.kind === 'lost') fx.shake = 10;
        if (e.kind === 'break' && state.combo > 1) fx.floaters.push({ x: e.x, y: e.y, text: `x${state.combo}`, life: 1, color: '#ffe066' });
        if (e.kind === 'catch') fx.floaters.push({ x: e.x, y: e.y - 20, text: '+1 FRAGMENT', life: 1.2, color: '#ffd23f' });
      }
      state.effects.length = 0;
      fx.sparks = fx.sparks.filter((sp) => {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 300 * dt;
        sp.life -= dt * 1.6;
        return sp.life > 0;
      });
      fx.floaters = fx.floaters.filter((f) => {
        f.y -= 40 * dt;
        f.life -= dt;
        return f.life > 0;
      });
      fx.shake = Math.max(0, fx.shake - dt * 40);

      draw(ctx, state, fx, reducedMotion);
      const key = `${state.score}|${state.lives}|${state.collected}|${state.rewindsLeft}`;
      if (key !== hudKey) {
        hudKey = key;
        callbacks.current.onHud?.({ score: state.score, lives: state.lives, collected: state.collected, needed: state.fragmentsNeeded, rewinds: state.rewindsLeft });
      }
      if (state.lastEvent !== lastEvent) {
        lastEvent = state.lastEvent;
        setAnnounce(lastEvent);
        setStatus(state.status);
      }
      if (!ended && (state.status === 'won' || state.status === 'lost')) {
        ended = true;
        if (state.status === 'won') callbacks.current.onWin(state.score);
        else callbacks.current.onLose(state.score);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointermove', onPointer);
      canvas.removeEventListener('pointerdown', onClick);
    };
  }, [assist, round, reducedMotion]);

  return (
    <div className="breakout">
      <div className="crt">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          tabIndex={0}
          className="breakout__canvas"
          role="application"
          aria-label="Jeu Casse-Temps. Flèches gauche et droite ou Q et D pour bouger, Espace pour lancer, R pour remonter le temps, P pour la pause."
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <div className="breakout__controls">
        <label className="switch">
          <input type="checkbox" checked={assist} onChange={(e) => setAssist(e.target.checked)} />
          <span>Mode assisté</span>
        </label>
        {status === 'lost' && (
          <button type="button" className="btn btn--primary" onClick={() => setRound((r) => r + 1)}>
            Rejouer
          </button>
        )}
      </div>
    </div>
  );
}
