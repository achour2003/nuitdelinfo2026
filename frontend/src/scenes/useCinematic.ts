import { useCallback, useEffect, useRef, useState } from 'react';
import type { CineLine, WorldCue } from './cinematics';

/**
 * Plays a list of subtitle lines with timings; fires each line's cue once.
 * The player can advance (Enter) or skip (Escape) at any time.
 */
export function useCinematic(
  lines: CineLine[] | null,
  onCue: (cue: WorldCue) => void,
  onDone: (skipped: boolean) => void,
) {
  const [index, setIndex] = useState(0);
  const cuedRef = useRef(-1);
  const doneRef = useRef(false);
  const cbRef = useRef({ onCue, onDone });
  cbRef.current = { onCue, onDone };

  useEffect(() => {
    setIndex(0);
    cuedRef.current = -1;
    doneRef.current = false;
  }, [lines]);

  const finish = useCallback((skipped: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    cbRef.current.onDone(skipped);
  }, []);

  useEffect(() => {
    if (!lines) return;
    if (index >= lines.length) {
      finish(false);
      return;
    }
    const line = lines[index];
    if (line.cue && cuedRef.current < index) {
      cuedRef.current = index;
      cbRef.current.onCue(line.cue);
    }
    const timer = setTimeout(() => setIndex((i) => i + 1), line.ms);
    return () => clearTimeout(timer);
  }, [lines, index, finish]);

  const next = useCallback(() => setIndex((i) => i + 1), []);
  const skip = useCallback(() => finish(true), [finish]);

  return { index, line: lines && index < lines.length ? lines[index] : null, next, skip };
}
