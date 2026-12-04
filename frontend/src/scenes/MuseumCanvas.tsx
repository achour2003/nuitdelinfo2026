import { useEffect, useRef } from 'react';
import { errorContext, logger } from '../lib/logger';
import { MuseumWorld, type WorldEvents } from './MuseumWorld';

/** Hosts the Babylon canvas. The world instance is handed to the parent via onReady. */
export function MuseumCanvas({
  events,
  reducedMotion,
  onReady,
  onFatal,
}: {
  events: WorldEvents;
  reducedMotion: boolean;
  onReady: (world: MuseumWorld | null) => void;
  onFatal: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const cbRef = useRef({ onReady, onFatal });
  cbRef.current = { onReady, onFatal };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let world: MuseumWorld | null = null;
    try {
      world = new MuseumWorld(
        canvas,
        {
          onFocus: (id) => eventsRef.current.onFocus(id),
          onActivate: (id) => eventsRef.current.onActivate(id),
          onError: (err, where) => {
            logger.error('frontend.3d', `Babylon error in ${where}`, errorContext(err));
            eventsRef.current.onError(err, where);
          },
        },
        reducedMotion,
      );
      cbRef.current.onReady(world);
      if (import.meta.env.DEV) (window as unknown as { __world?: MuseumWorld }).__world = world; // debug hook (dev only)
      logger.info('frontend.3d', 'Museum scene loaded', { reducedMotion });
    } catch (err) {
      logger.error('frontend.3d', 'Could not start the 3D scene, switching to 2.5D', errorContext(err));
      cbRef.current.onFatal();
    }
    const onLost = () => {
      logger.error('frontend.3d', 'WebGL context lost, switching to 2.5D');
      cbRef.current.onFatal();
    };
    canvas.addEventListener('webglcontextlost', onLost);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      cbRef.current.onReady(null);
      world?.dispose();
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      className="museum-canvas"
      tabIndex={0}
      aria-label="Salle du musée en 3D. Z Q S D ou W A S D ou flèches pour te déplacer, glisser la souris pour regarder, E pour examiner. Touche L pour la liste accessible des exposés."
    />
  );
}
