import { useEffect, useRef, useState } from 'react';
import { useGame } from '../game/GameContext';
import { audio } from '../lib/audio';

/**
 * The sound toggle. The engine lives in lib/audio; this component turns it on/off,
 * follows the era and plays a jingle on discoveries, components and phase changes.
 */
export function Soundscape() {
  const { progress } = useGame();
  const [enabled, setEnabled] = useState(audio.on);
  const [error, setError] = useState(false);

  async function start() {
    const ok = await audio.enable();
    setEnabled(ok);
    setError(!ok);
  }

  // Browsers need a gesture: if the player chose sound earlier, resume on their first input.
  useEffect(() => {
    const resume = () => {
      if (audio.wanted && !audio.on) void start();
    };
    const visibility = () => {
      if (document.hidden) audio.pause();
      else audio.resume();
    };
    const click = (event: MouseEvent) => {
      if ((event.target as Element)?.closest?.('button,summary,a')) audio.play('click');
    };
    document.addEventListener('pointerdown', resume);
    document.addEventListener('keydown', resume);
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('click', click);
    return () => {
      document.removeEventListener('pointerdown', resume);
      document.removeEventListener('keydown', resume);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('click', click);
    };
  }, []);

  useEffect(() => {
    audio.setEra(progress.eraIndex);
  }, [progress.eraIndex]);

  const discovered = useRef(progress.discovered.length);
  useEffect(() => {
    if (progress.discovered.length > discovered.current) audio.play('discover');
    discovered.current = progress.discovered.length;
  }, [progress.discovered.length]);

  const earned = useRef(progress.componentsEarned.length);
  useEffect(() => {
    if (progress.componentsEarned.length > earned.current) audio.play('success');
    earned.current = progress.componentsEarned.length;
  }, [progress.componentsEarned.length]);

  useEffect(() => {
    if (progress.phase === 'jumping') audio.play('teleport');
    if (progress.phase === 'finished') audio.play('success');
  }, [progress.phase]);

  return (
    <button
      className="sound-toggle"
      type="button"
      aria-pressed={enabled}
      onClick={() => {
        if (enabled) {
          audio.disable();
          setEnabled(false);
        } else void start();
      }}
    >
      {enabled ? '♫ Couper le son' : error ? '♫ Réessayer le son' : '♫ Activer le son'}
    </button>
  );
}
