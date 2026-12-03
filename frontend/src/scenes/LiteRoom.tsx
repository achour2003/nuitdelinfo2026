import type { Innovation, SceneId } from '../game/types';
import { ARCADE_ID, MACHINE_ID, visualFor } from './eraConfig';


/**
 * 2.5D fallback (no WebGL, weak device, or user choice). Same game, same
 * callbacks, plain buttons: fully keyboard and screen-reader friendly.
 */
export function LiteRoom({
  sceneId,
  exhibits,
  discovered,
  components,
  withArcade,
  onActivate,
}: {
  sceneId: SceneId;
  exhibits: Innovation[];
  discovered: string[];
  components: number;
  withArcade: boolean;
  onActivate: (id: string) => void;
}) {
  const v = visualFor(sceneId);
  return (
    <div className={`lite-room lite-room--${v.style}`} style={{ background: v.css }}>
      <div className="lite-room__banner">
        <strong>{v.title}</strong>
        <span>{v.subtitle}</span>
      </div>
      <ul className="lite-room__exhibits" aria-label="Exposés de la salle">
        {exhibits.map((x) => (
          <li key={x.id}>
            <button
              type="button"
              className={`lite-exhibit ${discovered.includes(x.id) ? 'lite-exhibit--found' : ''}`}
              style={{ borderColor: v.accent }}
              onClick={() => onActivate(x.id)}
            >
              <span className="lite-exhibit__year">{x.year}</span>
              <span className="lite-exhibit__title">{x.title}</span>
              <span className="lite-exhibit__field">
                {x.field}
                {x.speculative ? ' · futur imaginé' : ''}
              </span>
              <span className="lite-exhibit__status">{discovered.includes(x.id) ? '✓ découvert' : '? nouveau'}</span>
            </button>
          </li>
        ))}
      </ul>
      {withArcade && (
        <button type="button" className="lite-arcade" onClick={() => onActivate(ARCADE_ID)}>
          <span aria-hidden="true">🕹</span> Borne d'arcade « Casse-Temps »
        </button>
      )}
      {exhibits.length > 0 && (
        <button type="button" className="lite-machine" style={{ boxShadow: `0 0 40px ${v.accent}` }} onClick={() => onActivate(MACHINE_ID)}>
          <span aria-hidden="true">⌛</span> Station de réparation <small>({components}/4 composants)</small>
        </button>
      )}
    </div>
  );
}
