import { useEffect, useState } from 'react';

/**
 * Screen-space layer for time travel: glitch (RGB split, torn slices,
 * scanlines), flash (radial light burst) and jump (flash + year counter).
 * Reduced motion: a calm fade, no flicker. Never more than one bright flash.
 */
export function WarpOverlay({
  mode,
  from,
  to,
  reducedMotion,
  durationMs = 2600,
}: {
  mode: 'glitch' | 'flash' | 'jump';
  from?: number;
  to?: number;
  reducedMotion: boolean;
  durationMs?: number;
}) {
  const [year, setYear] = useState(from ?? 0);
  useEffect(() => {
    if (mode !== 'jump' || from === undefined || to === undefined) return;
    if (reducedMotion) {
      setYear(to);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      setYear(Math.round(from + (to - from) * t * t));
      if (t < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mode, from, to, reducedMotion, durationMs]);

  return (
    <div className={`warp warp--${mode} ${reducedMotion ? 'warp--calm' : ''}`} aria-hidden={mode !== 'jump'}>
      {mode === 'glitch' && (
        <>
          <div className="warp__scan" />
          <div className="warp__slices">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} style={{ top: `${8 + i * 13}%`, animationDelay: `${i * 0.13}s` }} />
            ))}
          </div>
          <p className="warp__error" data-text="ERREUR TEMPORELLE">
            ERREUR TEMPORELLE
          </p>
        </>
      )}
      {(mode === 'flash' || mode === 'jump') && (
        <>
          <div className="warp__rays" />
          <div className="warp__flash" />
        </>
      )}
      {mode === 'jump' && (
        <div className="warp__jump" role="status" aria-live="assertive">
          <span className="sr-only">
            Saut temporel de {from} vers {to}.
          </span>
          <strong aria-hidden="true">{year}</strong>
          <span aria-hidden="true">saut temporel</span>
        </div>
      )}
    </div>
  );
}
