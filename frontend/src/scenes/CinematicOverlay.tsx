import { useEffect, useRef } from 'react';
import type { CineLine } from './cinematics';

export function CinematicOverlay({
  line,
  index,
  total,
  onNext,
  onSkip,
}: {
  line: CineLine | null;
  index: number;
  total: number;
  onNext: () => void;
  onSkip: () => void;
}) {
  const skipRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    skipRef.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (e.key === 'Enter' || e.key === ' ') {
        if ((e.target as HTMLElement)?.tagName === 'BUTTON') return;
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onNext, onSkip]);

  return (
    <div className="cinematic" role="region" aria-label="Cinématique">
      <div className={`cinematic__fx cinematic__fx--${line?.cue ?? 'none'}`} aria-hidden="true" key={`fx-${index}`} />
      <div className="cinematic__bar cinematic__bar--top" />
      {(line?.cue === 'establish' || line?.cue === 'arrive' || line?.cue === 'celebrate') && (
        <div className="shot-location" key={line.cue}>
          <span>{line.cue === 'arrive' ? 'Musée du Temps' : 'Atelier du prototype'}</span>
          <strong>{line.cue === 'arrive' ? '2006' : '2046'}</strong>
        </div>
      )}
      <div className="cinematic__bar cinematic__bar--bottom">
        <div className={`cinematic__subtitle cinematic__subtitle--${line?.speaker ?? 'Narration'}`} aria-live="polite" aria-atomic="true">
          {line && (
            <p key={index}>
              {line.speaker !== 'Narration' && <strong>{line.speaker} : </strong>}
              {line.text}
            </p>
          )}
        </div>
        <div className="cinematic__controls">
          <span className="cinematic__progress" aria-hidden="true">
            {Array.from({ length: total }, (_, i) => (
              <span key={i} className={i <= index ? 'on' : ''} />
            ))}
          </span>
          <button type="button" onClick={onNext}>
            Suivant <kbd>Entrée</kbd>
          </button>
          <button type="button" ref={skipRef} onClick={onSkip}>
            Passer <kbd>Échap</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}
