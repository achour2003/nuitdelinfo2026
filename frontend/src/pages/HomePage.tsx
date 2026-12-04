import { useEffect } from 'react';
import { Tiko } from '../companion/Tiko';
import { ERAS } from '../game/eras';
import { useGame } from '../game/GameContext';
import { useReducedMotion } from '../lib/useReducedMotion';
import { visualFor } from '../scenes/eraConfig';
import { Icon } from '../ui/Icon';
import './home.css';

const art = (file: string) => `${import.meta.env.BASE_URL}art/${file}`;

/** Gold dust drifting over the hero: fixed positions so the page renders the same every time. */
const MOTES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: -((i * 1.7) % 14),
  duration: 12 + ((i * 5) % 9),
  size: 2 + (i % 3),
}));

const STEPS = [
  { icon: 'map', title: 'Explore', text: 'Marche dans chaque salle et examine les inventions de l’époque.' },
  { icon: 'gamepad', title: 'Joue', text: 'Borne d’arcade, énigmes, contrôle de sortie : chaque salle a son épreuve.' },
  { icon: 'hourglass', title: 'Répare', text: 'Rassemble les quatre composants du prototype et rentre en 2046.' },
] as const;

export function HomePage() {
  const { progress, era, dispatch } = useGame();
  const reducedMotion = useReducedMotion();
  useReveal();
  const started = progress.phase !== 'intro' || progress.discovered.length > 0;
  const continuing = started && progress.phase !== 'finished';
  const playLabel = continuing ? `Reprendre · ${era.name}` : 'Jouer l’aventure';
  const repaired = progress.componentsEarned.length;

  return (
    <main id="main" tabIndex={-1} className="home">
      <section className="home-hero" aria-labelledby="home-title">
        <picture className="home-hero__art">
          <source media="(max-width: 620px)" srcSet={art('observatory-mobile.webp')} />
          <img src={art('observatory.webp')} alt="" fetchPriority="high" />
        </picture>
        <div className="home-hero__dust" aria-hidden="true">
          {MOTES.map((m, i) => (
            <i
              key={i}
              style={{ left: `${m.left}%`, width: m.size, height: m.size, animationDelay: `${m.delay}s`, animationDuration: `${m.duration}s` }}
            />
          ))}
        </div>

        <nav className="home-nav" aria-label="Navigation principale">
          <a href="#/" className="home-nav__brand">
            <span className="home-nav__mark">
              <Icon name="hourglass" size={22} />
            </span>
            Tempora
          </a>
          <div className="home-nav__links">
            <a href="#salles" onClick={(e) => scrollTo(e, 'salles')}>
              Les salles
            </a>
            <a href="#jouer" onClick={(e) => scrollTo(e, 'jouer')}>
              Comment jouer
            </a>
            <a href="#tiko" onClick={(e) => scrollTo(e, 'tiko')}>
              Tiko
            </a>
            <a href="/presentation/">Présentation</a>
            <a href="#/museum" className="home-nav__cta">
              <Icon name="gamepad" size={18} /> Essayer le jeu
            </a>
          </div>
        </nav>

        <div className="home-hero__content">
          <p className="home-pill">Aventure 3D · Nuit de l’Info 2026</p>
          <h1 id="home-title" className="home-hero__title">
            Tempora
            <span>Le Musée du Temps</span>
          </h1>
          <p className="home-hero__pitch">Explore quatre époques. Retrouve les fragments. Rentre en 2046.</p>
          <div className="home-hero__cta">
            <a className="home-btn home-btn--gold" href="#/museum">
              <Icon name="play" size={17} /> {playLabel}
            </a>
            <a className="home-btn home-btn--glass" href="#salles" onClick={(e) => scrollTo(e, 'salles')}>
              <Icon name="map" size={18} /> Les salles
            </a>
            {started && (
              <button type="button" className="home-btn home-btn--glass" onClick={() => dispatch({ type: 'RESET' })}>
                Recommencer depuis 2046
              </button>
            )}
          </div>
          <p className="home-hero__ticket">
            <span>
              <Icon name="clock" size={15} /> ≈ 15 min
            </span>
            <span>
              <Icon name="keyboard" size={17} /> Clavier &amp; souris
            </span>
          </p>
        </div>

        <ol className="home-timeline" aria-label={`Parcours : ${repaired} salle(s) réparée(s) sur ${ERAS.length}`}>
          {ERAS.map((e, i) => (
            <li
              key={e.id}
              className={i < repaired ? 'is-done' : i === repaired ? 'is-current' : ''}
              style={{ '--era': visualFor(e.id).accent } as React.CSSProperties}
            >
              <b>{e.startYear}</b>
              <span>{e.name}</span>
            </li>
          ))}
          <li className={`home-timeline__home ${repaired >= ERAS.length ? 'is-done' : ''}`}>
            <b>2046</b>
            <span>Retour</span>
          </li>
        </ol>
      </section>

      <section id="salles" className="home-section" aria-labelledby="salles-title" data-reveal>
        <header className="home-heading">
          <div>
            <p className="home-eyebrow">Le parcours</p>
            <h2 id="salles-title">Les salles du musée</h2>
          </div>
          <p className="home-heading__aside">
            <Icon name="cube" size={17} /> {ERAS.reduce((n, e) => n + e.exhibits.length, 0)} inventions, de l’iPhone à la fusion
          </p>
        </header>
        <ol className="home-rooms">
          {ERAS.map((e) => {
            const v = visualFor(e.id);
            const done = progress.componentsEarned.includes(e.component.id);
            return (
              <li key={e.id} className={`home-room ${done ? 'is-done' : ''}`} style={{ '--era': v.accent } as React.CSSProperties} tabIndex={0}>
                <img className="home-room__art" src={art(`${e.id}.webp`)} alt="" loading="lazy" width="762" height="506" />
                <div className="home-room__top">
                  <span>{e.label}</span>
                  <b>{e.years}</b>
                </div>
                <div className="home-room__body">
                  <h3>{e.name}</h3>
                  <p className="home-room__tagline">{e.tagline}</p>
                  <ul className="home-room__list">
                    {e.exhibits.map((x) => (
                      <li key={x.id}>{x.title}</li>
                    ))}
                  </ul>
                  <p className="home-room__part">
                    {done ? '✓' : <Icon name="cube" size={14} />} {e.component.name}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section id="jouer" className="home-section" aria-labelledby="play-title" data-reveal>
        <header className="home-heading home-heading--center">
          <p className="home-eyebrow">Comment on joue</p>
          <h2 id="play-title">Trois gestes, quarante ans</h2>
        </header>
        <ol className="home-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="home-step">
              <span className="home-step__medal">
                <Icon name={s.icon} size={28} />
                <small>{['I', 'II', 'III'][i]}</small>
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="tiko" className="home-section home-tiko" aria-labelledby="tiko-title" data-reveal>
        <div className="home-tiko__text">
          <p className="home-eyebrow">Ton compagnon</p>
          <h2 id="tiko-title">Tiko, ton assistant IA</h2>
          <p className="home-tiko__lead">Il t’accompagne pendant toute la visite. Et il est malin.</p>
          <ul className="home-tiko__facts">
            <li>
              <kbd>T</kbd> pour lui parler, où que tu sois
            </li>
            <li>Il raconte comment chaque invention est née</li>
            <li>Il t’aide à réparer le prototype</li>
          </ul>
          <a className="home-btn home-btn--gold" href="#/museum">
            <Icon name="robot" size={18} /> Rencontrer Tiko
          </a>
        </div>
        <div className="home-tiko__stage" aria-hidden="true">
          <span className="home-tiko__orbit home-tiko__orbit--a" />
          <span className="home-tiko__orbit home-tiko__orbit--b" />
          <p className="comic home-tiko__bubble">Salut ! Moi c’est Tiko. Une question ? Je suis juste à côté de toi.</p>
          <div className="home-tiko__bot">
            <Tiko mood="happy" size={200} animated={!reducedMotion} />
          </div>
        </div>
      </section>

      <section className="home-final" aria-labelledby="final-title" data-reveal>
        <img className="home-final__art" src={art('observatory.webp')} alt="" loading="lazy" />
        <p className="home-final__quote">« Pour revenir vers le futur, il faut d’abord comprendre comment on y est arrivé. »</p>
        <h2 id="final-title">Prêt à remonter le temps ?</h2>
        <a className="home-btn home-btn--gold home-btn--big" href="#/museum">
          <Icon name="play" size={18} /> {playLabel}
        </a>
      </section>

      <footer className="home-footer">
        <span className="home-nav__brand">
          <span className="home-nav__mark">
            <Icon name="hourglass" size={18} />
          </span>
          Tempora
        </span>
        <p>Le Musée du Temps · Nuit de l’Info 2026 · Modèles 3D CC0 Poly Haven</p>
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
      { threshold: 0.12 },
    );
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);
}
