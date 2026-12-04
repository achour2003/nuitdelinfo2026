import { useCompanion } from '../companion/CompanionContext';
import { TikoConversation } from '../companion/TikoConversation';
import { ERAS } from '../game/eras';
import { useGame } from '../game/GameContext';
import { visualFor } from '../scenes/eraConfig';
import { Icon } from '../ui/Icon';
import { JURY_QUERIES } from './copilotInfo';

export function HomePage() {
  const { progress, era, dispatch } = useGame();
  const companion = useCompanion();
  const started = progress.phase !== 'intro' || progress.discovered.length > 0;
  const continuing = started && progress.phase !== 'finished';

  return (
    <main id="main" tabIndex={-1} className="landing">
      <nav className="topnav" aria-label="Navigation principale">
        <a href="#/" className="brand">
          <span className="brand__mark"><Icon name="hourglass" size={25} /></span>
          Tempora
        </a>
        <div className="topnav__links">
          <a href="#salles" onClick={(e) => scrollTo(e, 'salles')}>
            Les salles
          </a>
          <a href="#tiko" onClick={(e) => scrollTo(e, 'tiko')}>
            Tiko
          </a>
          <a href="#/copilot">Transparence IA</a>
          <a href="#/museum" className="topnav__cta">
            <Icon name="gamepad" size={18} /> Essayer le jeu
          </a>
        </div>
      </nav>
      <section className="hero">
        <picture className="hero__art">
          <source media="(max-width: 620px)" srcSet={`${import.meta.env.BASE_URL}art/observatory-mobile.webp`} />
          <img src={`${import.meta.env.BASE_URL}art/observatory.webp`} alt="" fetchPriority="high" />
        </picture>
        <div className="hero__content">
          <p className="eyebrow">Aventure 3D <b aria-hidden="true">/</b> Nuit de l'Info 2026</p>
          <h1 className="hero__title">
            Tempora
            <span>Le Musée du Temps</span>
          </h1>
          <p className="hero__pitch">
            Explore quatre époques. Retrouve les fragments. Rentre en 2046.
          </p>
          <div className="hero__cta">
            <a className="btn btn--brass btn--hero" href="#/museum">
              <Icon name="play" size={17} /> {continuing ? `Reprendre · ${era.name}` : 'Jouer l’aventure'}
            </a>
            <a className="btn btn--ghost" href="#salles" onClick={(e) => scrollTo(e, 'salles')}><Icon name="map" size={18} /> Les salles</a>
            {started && (
              <button type="button" className="btn btn--ghost" onClick={() => dispatch({ type: 'RESET' })}>
                Recommencer depuis 2046
              </button>
            )}
          </div>
          <p className="hero__ticket">
            <span><Icon name="clock" size={15} /> ≈ 15 min</span>
            <span><Icon name="keyboard" size={17} /> Clavier &amp; souris</span>
          </p>
        </div>
        <div className="hero__route" aria-hidden="true">2006 <i /> 2046</div>
      </section>

      <section id="salles" className="section" aria-labelledby="salles-title">
        <div className="collection-heading">
          <div><p className="eyebrow">Le parcours</p>
            <h2 id="salles-title" className="section__title">Les salles du musée</h2></div>
          <span><Icon name="cube" size={17} /> {ERAS.reduce((n, e) => n + e.exhibits.length, 0)} inventions</span>
        </div>
        <ol className="rooms">
          {ERAS.map((e) => {
            const v = visualFor(e.id);
            const done = progress.componentsEarned.includes(e.component.id);
            return (
              <li key={e.id} className={`room-card ${done ? 'room-card--done' : ''}`} style={{ '--era': v.accent, '--era-bg': v.css } as React.CSSProperties}>
                <div className="room-card__art" aria-hidden="true">
                  <img src={`${import.meta.env.BASE_URL}art/${e.id}.webp`} alt="" loading="lazy" width="762" height="506" />
                  <span>{e.label}</span>
                </div>
                <div className="room-card__body">
                  <p className="room-card__kicker">
                    {e.years}
                    {e.startYear >= 2026 && <span className="tag tag--spec">Futur imaginé</span>}
                  </p>
                  <h3>{e.name}</h3>
                  <details className="room-catalog">
                    <summary>Les inventions <Icon name="plus" size={16} /></summary>
                    <ul>{e.exhibits.map((x) => <li key={x.id}>{x.title}</li>)}</ul>
                  </details>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section id="tiko" className="section tiko-section" aria-labelledby="copilot-title">
        <div>
          <p className="eyebrow">Ton guide</p>
          <h2 id="copilot-title" className="section__title">
            Un indice de Tiko ?
          </h2>
          <details><summary>Questions et réglages du guide</summary>
          <ul className="queries">
            {JURY_QUERIES.map((q) => (
              <li key={q.text}>
                <button type="button" className="query" onClick={() => void companion.ask(q.text)}>
                  {q.trap && <span className="tag tag--trap">piège</span>} « {q.text} »
                </button>
              </li>
            ))}
          </ul>
          <p className="ai-state">
            <span className={`dot ${progress.aiEnabled ? 'dot--on' : ''}`} aria-hidden="true" />
            IA : <strong>{progress.aiEnabled ? 'activée (via notre serveur)' : 'désactivée — mode dégradé'}</strong>
            <button type="button" className="btn btn--small" onClick={() => dispatch({ type: 'SET_AI', enabled: !progress.aiEnabled })}>
              {progress.aiEnabled ? "Couper l'IA" : "Réactiver l'IA"}
            </button>
            <a href="#/copilot">Comment marche Tiko ?</a>
          </p>
          </details>
        </div>
        <TikoConversation variant="page" />
      </section>

      <footer className="footer">
        <p className="footer__meta">
          Tempora · Le Musée du Temps — Nuit de l'Info 2026 · Modèles 3D CC0 Poly Haven · <a href="#/copilot">Transparence IA</a>
        </p>
      </footer>
    </main>
  );
}

function scrollTo(e: React.MouseEvent, id: string) {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView?.({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
