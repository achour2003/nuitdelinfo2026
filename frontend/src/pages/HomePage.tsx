import { useCompanion } from '../companion/CompanionContext';
import { Tiko } from '../companion/Tiko';
import { ERAS } from '../game/eras';
import { useGame } from '../game/GameContext';
import { useReducedMotion } from '../lib/useReducedMotion';
import { JURY_QUERIES } from './copilotInfo';

export function HomePage() {
  const { progress, era, dispatch } = useGame();
  const companion = useCompanion();
  const reducedMotion = useReducedMotion();
  const started = progress.phase !== 'intro' || progress.discovered.length > 0;

  return (
    <main id="main" tabIndex={-1} className="home">
      <section className="home__hero">
        <div className="home__text">
          <p className="home__kicker">Nuit de l'Info 2026 · Escape game éducatif</p>
          <h1>Le Musée du Temps</h1>
          <p className="home__pitch">
            2046. Le prototype temporel s'emballe et t'envoie en <strong>2006</strong>, avec Tiko, ton robot compagnon. Même pièce,
            autre monde. Traverse <strong>40 ans d'innovations</strong> — médecine, IA, énergie, transport — résous les épreuves et
            récupère les 4 composants pour rentrer.
          </p>
          <div className="home__cta">
            <a className="btn btn--primary btn--big" href="#/museum">
              {started && progress.phase !== 'finished' ? `Continuer — ${era.label} (${era.years})` : 'Entrer dans le musée'}
            </a>
            {started && (
              <button type="button" className="btn" onClick={() => dispatch({ type: 'RESET' })}>
                Recommencer depuis 2046
              </button>
            )}
          </div>
          <ol className="home__eras" aria-label="Les quatre salles">
            {ERAS.map((e) => (
              <li key={e.id} className={progress.componentsEarned.includes(e.component.id) ? 'done' : ''}>
                <strong>{e.years}</strong> <span>{e.tagline}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="home__tiko" aria-hidden="true">
          <Tiko mood="happy" size={180} animated={!reducedMotion} />
        </div>
      </section>

      <section className="home__copilot" aria-labelledby="copilot-title">
        <h2 id="copilot-title">Tiko, ton copilote de visite</h2>
        <p>
          <strong>Son rôle précis :</strong> t'expliquer les innovations du musée, diagnostiquer le prototype et te guider vers le
          prochain composant. Il est <strong>transparent</strong> : il peut se tromper sur les dates, les salles 2026+ sont un futur
          imaginé, et il fonctionne aussi <strong>sans IA</strong> (mode dégradé, réponses scriptées).
        </p>
        <p>Essaie une question (réponse dans la bulle de Tiko, en bas à droite) :</p>
        <ul className="home__queries">
          {JURY_QUERIES.map((q) => (
            <li key={q.text}>
              <button type="button" className="btn" onClick={() => void companion.ask(q.text)}>
                {q.trap && <span className="tag tag--trap">piège</span>} « {q.text} »
              </button>
            </li>
          ))}
        </ul>
        <p className="home__mode">
          IA : <strong>{progress.aiEnabled ? 'activée (via notre serveur)' : 'désactivée — mode dégradé'}</strong>{' '}
          <button type="button" className="btn btn--small" onClick={() => dispatch({ type: 'SET_AI', enabled: !progress.aiEnabled })}>
            {progress.aiEnabled ? "Couper l'IA" : "Réactiver l'IA"}
          </button>{' '}
          · <a href="#/copilot">Comment marche Tiko ?</a>
        </p>
      </section>
    </main>
  );
}
