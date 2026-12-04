import { useEffect, useRef, useState } from 'react';
import { useGame } from '../game/GameContext';
import { readJson, writeJson } from '../lib/storage';

const chords = [[50,57,62,66],[47,54,59,62],[43,50,59,62],[45,52,57,61]];
function note(ctx: AudioContext, midi: number, when: number, length: number, gain: number) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.value = 440 * 2 ** ((midi-69)/12);
  env.gain.setValueAtTime(.0001, when);
  env.gain.exponentialRampToValueAtTime(gain, when + Math.min(.25,length/4));
  env.gain.exponentialRampToValueAtTime(.0001, when + length);
  osc.connect(env).connect(ctx.destination);
  osc.start(when);
  osc.stop(when + length);
  osc.onended = () => { osc.disconnect(); env.disconnect(); };
}

export function Soundscape() {
  const { progress } = useGame();
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const preference = useRef(readJson('tempora.audio', false));
  const era = useRef(progress.eraIndex);
  era.current = progress.eraIndex;

  async function start() {
    try {
      // Create and resume audio directly within the browser's user gesture.
      const ctx = audio.current ?? new AudioContext();
      audio.current = ctx;
      await ctx.resume();
      if (!preference.current || ctx !== audio.current) return;
      setError(false);
      setEnabled(true);
    } catch {
      preference.current = false;
      setError(true);
    }
  }

  useEffect(() => {
    const resumeSaved = () => {
      if (preference.current && !audio.current) void start();
    };
    document.addEventListener('pointerdown', resumeSaved);
    document.addEventListener('keydown', resumeSaved);
    return () => {
      document.removeEventListener('pointerdown', resumeSaved);
      document.removeEventListener('keydown', resumeSaved);
      void audio.current?.close();
      audio.current = null;
    };
  }, []);

  useEffect(() => {
    const ctx = audio.current;
    if (!enabled || !ctx) return;
    let bar = 0;
    const play = () => {
      if (document.hidden || ctx.state !== 'running') return;
      const chord = chords[(bar++ + era.current) % chords.length];
      chord.forEach((pitch, i) => note(ctx, pitch, ctx.currentTime + i * .12, 4.2, .045));
      [2, 1, 3].forEach((degree, i) => note(ctx, chord[degree] + 12, ctx.currentTime + .45 + i * .9, 1.6, .055));
    };
    play();
    const timer = window.setInterval(play, 4000);
    const click = (event: MouseEvent) => {
      if (ctx.state === 'running' && (event.target as Element)?.closest?.('button,summary,a,canvas')) {
        note(ctx, 76, ctx.currentTime, .18, .04);
      }
    };
    const visibility = () => {
      if (document.hidden) void ctx.suspend();
      else void ctx.resume().catch(() => setEnabled(false));
    };
    document.addEventListener('click', click);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('click', click);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [enabled]);

  useEffect(() => {
    const ctx = audio.current;
    if (!enabled || ctx?.state !== 'running') return;
    [62, 69, 74].forEach((pitch, i) => note(ctx, pitch, ctx.currentTime + i * .14, .65, .05));
  }, [progress.discovered.length, progress.phase, progress.componentsEarned.length, enabled]);

  return <button className="sound-toggle" type="button" aria-pressed={enabled} onClick={() => {
    preference.current = !enabled;
    writeJson('tempora.audio', !enabled);
    if (!enabled) void start();
    else {
      setEnabled(false);
      void audio.current?.suspend();
    }
  }}>{enabled ? '♫ Couper le son' : error ? '♫ Réessayer le son' : '♫ Activer le son'}</button>;
}
