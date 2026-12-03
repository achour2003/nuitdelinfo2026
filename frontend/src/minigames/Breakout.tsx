import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../lib/useReducedMotion';
import { createGame, step, togglePause, type BreakoutInput, type BreakoutState } from './breakoutEngine';

const W = 640;
const H = 420;

function draw(ctx: CanvasRenderingContext2D, s: BreakoutState, reducedMotion: boolean): void {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b1020');
  g.addColorStop(1, '#1a2340');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const b of s.bricks) {
    if (!b.alive) continue;
    if (b.kind === 'fragment') {
      ctx.fillStyle = '#f6c945';
      ctx.shadowColor = '#f6c945';
      ctx.shadowBlur = reducedMotion ? 0 : 12;
    } else {
      ctx.fillStyle = b.hp > 1 ? '#718096' : '#a0aec0';
      ctx.shadowBlur = 0;
    }
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0b1020';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText(b.kind === 'fragment' ? '⚙ Fragment' : b.label, b.x + b.w / 2, b.y + b.h / 2, b.w - 4);
  }

  // Rewind trail: the ball's recent past (the thing R brings you back to).
  if (!reducedMotion && s.history.length > 0) {
    for (let i = 0; i < s.history.length; i += 6) {
      const h = s.history[i];
      ctx.fillStyle = `rgba(79, 209, 197, ${(i / s.history.length) * 0.35})`;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const f of s.fragments) {
    ctx.fillStyle = '#f6c945';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b1020';
    ctx.font = 'bold 12px system-ui';
    ctx.fillText('⚙', f.x, f.y + 1);
  }

  ctx.fillStyle = '#4fd1c5';
  ctx.fillRect(s.paddle.x, s.paddle.y, s.paddle.w, s.paddle.h);
  ctx.fillStyle = '#0b1020';
  ctx.font = 'bold 9px system-ui';
  ctx.fillText('PROTOTYPE', s.paddle.x + s.paddle.w / 2, s.paddle.y + s.paddle.h / 2 + 1);

  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(s.ball.x, s.ball.y, s.ball.r, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.font = '14px system-ui';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`Score ${s.score}`, 12, 20);
  ctx.fillText(`Vies ${'♥'.repeat(Math.max(0, s.lives))}`, 120, 20);
  ctx.fillText(`Fragments ${s.collected}/${s.fragmentsNeeded}`, 240, 20);
  ctx.fillText(`Retours ⟲ ${s.rewindsLeft}`, 420, 20);

  if (s.status !== 'playing') {
    ctx.fillStyle = 'rgba(11,16,32,0.75)';
    ctx.fillRect(0, H / 2 - 40, W, 80);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px system-ui';
    const msg =
      s.status === 'ready'
        ? 'Espace : lancer la balle'
        : s.status === 'paused'
          ? 'Pause — P pour reprendre'
          : s.status === 'won'
            ? 'Bobine chronale réparée !'
            : 'Perdu… Rejouer ?';
    ctx.fillText(msg, W / 2, H / 2);
  }
}

export function Breakout({
  onWin,
  onLose,
}: {
  onWin: (score: number) => void;
  onLose: (score: number) => void;
}) {
  const reducedMotion = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [assist, setAssist] = useState(reducedMotion);
  const [round, setRound] = useState(0);
  const [announce, setAnnounce] = useState('');
  const [status, setStatus] = useState<BreakoutState['status']>('ready');
  const callbacks = useRef({ onWin, onLose });
  callbacks.current = { onWin, onLose };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const state = createGame({ width: W, height: H, assist });
    const keys = { left: false, right: false, launch: false, rewind: false };
    let pointerX: number | undefined;
    let last = performance.now();
    let raf = 0;
    let lastEvent = '';
    let ended = false;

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
      const dt = (now - last) / 1000;
      last = now;
      const input: BreakoutInput = { ...keys, pointerX };
      step(state, input, dt);
      keys.launch = false;
      keys.rewind = false;
      draw(ctx, state, reducedMotion);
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
      <p className="breakout__rules">
        <strong>Casse-Temps :</strong> casse les technologies obsolètes, libère les briques dorées et{' '}
        <strong>attrape 3 fragments</strong> de la bobine avec ta raquette. Ta raquette est le prototype : <kbd>R</kbd>{' '}
        remonte la balle 1,5 s dans le passé (2 fois).
      </p>
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        tabIndex={0}
        className="breakout__canvas"
        role="application"
        aria-label="Jeu Casse-Temps. Flèches gauche et droite ou Q et D pour bouger, Espace pour lancer, R pour remonter le temps, P pour la pause."
      />
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <div className="breakout__controls">
        <span>
          <kbd>←</kbd>
          <kbd>→</kbd> bouger · <kbd>Espace</kbd> lancer · <kbd>R</kbd> retour temporel · <kbd>P</kbd> pause
        </span>
        <label>
          <input type="checkbox" checked={assist} onChange={(e) => setAssist(e.target.checked)} />
          Mode assisté (raquette large, balle lente)
        </label>
        {status === 'lost' && (
          <button type="button" className="btn" onClick={() => setRound((r) => r + 1)}>
            Rejouer
          </button>
        )}
      </div>
    </div>
  );
}
