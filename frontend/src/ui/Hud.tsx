import { ERAS, REQUIRED_DISCOVERIES } from '../game/eras';
import type { Era, Progress } from '../game/types';

export function Hud({
  era,
  progress,
  discoveredHere,
  liteMode,
  onList,
  onHelp,
  onToggleLite,
}: {
  era: Era;
  progress: Progress;
  discoveredHere: number;
  liteMode: boolean;
  onList: () => void;
  onHelp: () => void;
  onToggleLite: () => void;
}) {
  return (
    <div className="hud">
      <section className="hud__era" aria-label="Salle actuelle">
        <p className="hud__label">
          {era.label} · {era.years}
        </p>
        <p className="hud__tagline">{era.tagline}</p>
        <p className="hud__count">
          Exposés découverts : {discoveredHere}/{era.exhibits.length}{' '}
          <small>({REQUIRED_DISCOVERIES} requis pour le prototype)</small>
        </p>
        <ul className="hud__components" aria-label={`Composants du prototype : ${progress.componentsEarned.length} sur ${ERAS.length}`}>
          {ERAS.map((e) => {
            const got = progress.componentsEarned.includes(e.component.id);
            return (
              <li key={e.id} className={got ? 'got' : ''} title={e.component.name}>
                <span aria-hidden="true">{got ? '⚙' : '·'}</span>
                <span className="sr-only">
                  {e.component.name} : {got ? 'récupéré' : 'manquant'}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <nav className="hud__actions" aria-label="Actions du musée">
        <button type="button" onClick={onList}>
          Exposés <kbd>L</kbd>
        </button>
        <button type="button" onClick={onHelp}>
          Commandes <kbd>?</kbd>
        </button>
        <button type="button" onClick={onToggleLite} aria-pressed={liteMode}>
          {liteMode ? 'Passer en 3D' : 'Mode 2.5D léger'}
        </button>
        <a href="#/" className="btn">
          Accueil
        </a>
      </nav>
    </div>
  );
}
