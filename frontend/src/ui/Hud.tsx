import { ERAS, REQUIRED_DISCOVERIES } from '../game/eras';
import type { Era, Progress } from '../game/types';
import { Icon } from './Icon';

export function Hud({
  era,
  progress,
  discoveredHere,
  objective,
  onCarnet,
  onList,
  onHelp,
  onTalk,
}: {
  era: Era;
  progress: Progress;
  discoveredHere: number;
  objective: string;
  onCarnet: () => void;
  onList: () => void;
  onHelp: () => void;
  onTalk: () => void;
}) {
  const pct = Math.min(100, (discoveredHere / era.exhibits.length) * 100);
  return (
    <>
      <div className="hud">
        <section className="hud__era glass" aria-label="Salle actuelle">
          <p className="hud__kicker">
            {era.label} · {era.years}
          </p>
          <p className="hud__name">{era.name}</p>
          <p className="hud__tagline">{era.tagline}</p>
          <div className="hud__progress">
            <div className="hud__bar" role="progressbar" aria-valuemin={0} aria-valuemax={era.exhibits.length} aria-valuenow={discoveredHere} aria-label="Exposés découverts">
              <span style={{ width: `${pct}%` }} />
              <i style={{ left: `${(REQUIRED_DISCOVERIES / era.exhibits.length) * 100}%` }} aria-hidden="true" />
            </div>
            <small>
              {discoveredHere}/{era.exhibits.length} inventions · {REQUIRED_DISCOVERIES} pour le contrôle de sortie
            </small>
          </div>
          <ul className="hud__components" aria-label={`Composants du prototype : ${progress.componentsEarned.length} sur ${ERAS.length}`}>
            {ERAS.map((e) => {
              const got = progress.componentsEarned.includes(e.component.id);
              return (
                <li key={e.id} className={got ? 'got' : ''} title={e.component.name}>
                  <span aria-hidden="true">⚙</span>
                  <span className="sr-only">
                    {e.component.name} : {got ? 'récupéré' : 'manquant'}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
        <nav className="hud__actions" aria-label="Actions du musée">
          <button type="button" className="glass" onClick={onList}>
            <Icon name="cube" size={16} /> Inventions <kbd>L</kbd>
          </button>
          <button type="button" className="glass" onClick={onCarnet}>
            <Icon name="book" size={16} /> Carnet <kbd>C</kbd>
          </button>
          <button type="button" className="glass hud__talk" onClick={onTalk}>
            Parler à Tiko <kbd>T</kbd>
          </button>
          <button type="button" className="glass" onClick={onHelp}>
            Commandes <kbd>?</kbd>
          </button>
          <a href="/presentation/" className="btn glass">
            Présentation
          </a>
          <a href="#/" className="btn glass">
            Accueil
          </a>
        </nav>
      </div>
      <p className="objective glass">
        <span>Objectif</span> {objective}
      </p>
    </>
  );
}
