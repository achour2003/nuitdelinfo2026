import { useEffect, useState } from 'react';

/** Year counter shown during a time jump (text-based: readable without the 3D effect). */
export function TimeJumpOverlay({ from, to, reducedMotion, durationMs = 2600 }: { from: number; to: number; reducedMotion: boolean; durationMs?: number }) {
  const [year, setYear] = useState(reducedMotion ? to : from);
  useEffect(() => {
    if (reducedMotion) return;
    const start = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      setYear(Math.round(from + (to - from) * t));
      if (t < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [from, to, reducedMotion, durationMs]);

  return (
    <div className={`time-jump ${reducedMotion ? 'time-jump--calm' : ''}`} role="status" aria-live="assertive">
      <p className="sr-only">Saut temporel de {from} vers {to}.</p>
      <div className="time-jump__year" aria-hidden="true">
        {year}
      </div>
      <div className="time-jump__label" aria-hidden="true">
        Saut temporel en cours…
      </div>
    </div>
  );
}
