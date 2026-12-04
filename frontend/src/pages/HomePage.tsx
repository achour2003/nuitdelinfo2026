import { useEffect } from 'react';
import { Tiko } from '../companion/Tiko';
import { ERAS } from '../game/eras';
import { useGame } from '../game/GameContext';
import { visualFor } from '../scenes/eraConfig';
import { Icon } from '../ui/Icon';
import { useReducedMotion } from '../lib/useReducedMotion';

export function HomePage() {
  const { progress, era, dispatch } = useGame();
  const reducedMotion = useReducedMotion();
  useReveal();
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

      <section id="salles" className="section" aria-labelledby="salles-title" data-reveal>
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

      <section className="section" aria-labelledby="play-title" data-reveal>
        <p className="eyebrow">Comment on joue</p>
        <h2 id="play-title" className="section__title">Trois gestes, quarante ans</h2>
        <ol className="steps">
          <li className="step">
            <span className="step__icon"><Icon name="map" size={26} /></span>
            <span className="step__n">01</span>
            <h3>Explore</h3>
            <p>Marche dans chaque salle et examine les inventions de l’époque.</p>
          </li>
          <li className="step">
            <span className="step__icon"><Icon name="gamepad" size={26} /></span>
            <span className="step__n">02</span>
            <h3>Joue</h3>
            <p>Borne d’arcade, énigmes, contrôle de sortie : chaque salle a son épreuve.</p>
          </li>
          <li className="step">
            <span className="step__icon"><Icon name="hourglass" size={26} /></span>
            <span className="step__n">03</span>
            <h3>Répare</h3>
            <p>Rassemble les quatre composants du prototype et rentre en 2046.</p>
          </li>
        </ol>
      </section>

      <section id="tiko" className="section tiko-pitch" aria-labelledby="tiko-title" data-reveal>
        <div className="tiko-pitch__text">
          <p className="eyebrow">Ton compagnon</p>
          <h2 id="tiko-title" className="section__title">Tiko, ton assistant IA</h2>
          <p className="tiko-pitch__lead">Il t’accompagne pendant toute la visite. Et il est malin.</p>
          <a className="btn btn--brass btn--hero" href="#/museum">
            <Icon name="robot" size={18} /> Rencontrer Tiko
          </a>
        </div>
        <div className="tiko-pitch__stage" aria-hidden="true">
          <div className="tiko-pitch__halo" />
          <p className="comic tiko-pitch__bubble">Salut ! Moi c’est Tiko. Une question ? Je suis juste à côté de toi.</p>
          <div className="tiko-pitch__bot">
            <Tiko mood="happy" size={190} animated={!reducedMotion} />
          </div>
        </div>
      </section>

      <section className="final-cta" aria-labelledby="final-title" data-reveal>
        <h2 id="final-title">Prêt à remonter le temps ?</h2>
        <a className="btn btn--brass btn--hero" href="#/museum">
          <Icon name="play" size={17} /> {continuing ? `Reprendre · ${era.name}` : 'Jouer l’aventure'}
        </a>
      </section>

      <footer className="footer">
        <p className="footer__meta">Tempora · Le Musée du Temps — Nuit de l'Info 2026 · Modèles 3D CC0 Poly Haven</p>
      </footer>
    </main>
  );
}

function scrollTo(e: React.MouseEvent, id: string) {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView?.({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/** Fade sections in as they scroll into view (instant when reduced motion is on). */
function useReveal() {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!('IntersectionObserver' in window) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      nodes.forEach((n) => n.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add('is-in'), io.unobserve(e.target))),
      { threshold: 0.15 },
    );
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);
}
