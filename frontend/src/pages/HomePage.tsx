import { Tiko } from '../companion/Tiko';
import { ERAS } from '../game/eras';
import { useGame } from '../game/GameContext';
import { useReducedMotion } from '../lib/useReducedMotion';
import './landing.css';

const shot = (id: string) => `${import.meta.env.BASE_URL}shots/room-${id}.jpg`;
const ROMAN = ['I', 'II', 'III', 'IV'];

/** The landing page, laid out like a museum leaflet. Images are real captures of the game. */
export function HomePage() {
  const { progress, era, dispatch } = useGame();
  const reducedMotion = useReducedMotion();
  const started = progress.phase !== 'intro' || progress.discovered.length > 0;
  const continuing = started && progress.phase !== 'finished';
  const playLabel = continuing ? `Reprendre · ${era.name}` : 'Jouer l’aventure';

  return (
    <main id="main" tabIndex={-1} className="lp">
      <nav className="lp-nav" aria-label="Navigation principale">
        <a href="#/" className="lp-nav__brand">
          Tempora
        </a>
        <div className="lp-nav__links">
          <a href="#salles" onClick={(e) => scrollTo(e, 'salles')}>
            Les salles
          </a>
          <a href="#jouer" onClick={(e) => scrollTo(e, 'jouer')}>
            Comment jouer
          </a>
          <a href="#tiko" onClick={(e) => scrollTo(e, 'tiko')}>
            Tiko
          </a>
          <a href="#/museum" className="lp-nav__play">
            Essayer le jeu
          </a>
        </div>
      </nav>

      <header className="lp-hero">
        <div className="lp-hero__text">
          <p className="lp-label">Nuit de l’Info 2026 · jeu 3D dans le navigateur</p>
          <h1 className="lp-hero__title">
            Tempora <span>Le Musée du Temps</span>
          </h1>
          <p className="lp-hero__lede">
            Ton prototype temporel est tombé en panne en 2006. Traverse quatre salles, de 2006 à 2046, découvre comment sont nées les
            inventions qui ont changé le monde et récupère les pièces pour rentrer chez toi.
          </p>
          <div className="lp-hero__actions">
            <a className="lp-btn" href="#/museum">
              {playLabel}
            </a>
            {started && (
              <button type="button" className="lp-btn lp-btn--quiet" onClick={() => dispatch({ type: 'RESET' })}>
                Recommencer
              </button>
            )}
            <span className="lp-hero__meta">≈ 15 min · clavier et souris</span>
          </div>
        </div>
        <figure className="lp-hero__shot">
          <img
            src={shot('e2006')}
            alt="La première salle du musée en 3D : des socles d’exposition, le prototype au centre et Tiko."
            width="1500"
            height="900"
            fetchPriority="high"
          />
          <figcaption>Salle I, « Le Monde dans la Poche ». Capture du jeu.</figcaption>
        </figure>
      </header>

      <section id="salles" className="lp-section lp-rooms" aria-labelledby="salles-title">
        <div className="lp-section__head">
          <h2 id="salles-title">Les salles du musée</h2>
          <p>{ERAS.reduce((n, e) => n + e.exhibits.length, 0)} inventions, de l’iPhone à la fusion. Chaque salle garde une pièce du prototype.</p>
        </div>
        <ol className="lp-rooms__list">
          {ERAS.map((e, i) => {
            const done = progress.componentsEarned.includes(e.component.id);
            return (
              <li key={e.id} className="lp-room">
                <span className="lp-room__num" aria-hidden="true">
                  {ROMAN[i]}
                </span>
                <div className="lp-room__text">
                  <p className="lp-room__years">{e.years}</p>
                  <h3>{e.name}</h3>
                  <p className="lp-room__tagline">{e.tagline}</p>
                  <p className="lp-room__items">{e.exhibits.map((x) => x.title).join(' · ')}</p>
                  <p className="lp-room__part">
                    {done ? '✓ Récupéré' : 'À récupérer'} : <strong>{e.component.name}</strong>
                  </p>
                </div>
                <img className="lp-room__shot" src={shot(e.id)} alt="" loading="lazy" width="1500" height="900" />
              </li>
            );
          })}
        </ol>
      </section>

      <section id="jouer" className="lp-section lp-howto" aria-labelledby="jouer-title">
        <div className="lp-section__head">
          <h2 id="jouer-title">Comment jouer</h2>
          <p>
            Dans chaque salle, examine au moins trois inventions : elles te donnent des indices de réparation. Passe ensuite l’épreuve de la
            salle, la borne d’arcade en salle I, le contrôle de sortie dans les autres.
          </p>
        </div>
        <dl className="lp-keys">
          <div>
            <dt>
              <kbd>Z</kbd> <kbd>Q</kbd> <kbd>S</kbd> <kbd>D</kbd>
            </dt>
            <dd>se déplacer</dd>
          </div>
          <div>
            <dt>
              <kbd>E</kbd>
            </dt>
            <dd>examiner une invention</dd>
          </div>
          <div>
            <dt>
              <kbd>T</kbd>
            </dt>
            <dd>parler à Tiko</dd>
          </div>
          <div>
            <dt>
              <kbd>C</kbd>
            </dt>
            <dd>ouvrir le carnet de réparation</dd>
          </div>
        </dl>
      </section>

      <section id="tiko" className="lp-section lp-tiko" aria-labelledby="tiko-title">
        <div className="lp-tiko__bot" aria-hidden="true">
          <Tiko mood="happy" size={150} animated={!reducedMotion} />
        </div>
        <div>
          <h2 id="tiko-title">Tiko, ton assistant IA</h2>
          <p className="lp-tiko__lede">Il t’accompagne pendant toute la visite. Et il est malin.</p>
          <p>Regarde une invention et appuie sur T : il te raconte comment elle est née.</p>
        </div>
      </section>

      <footer className="lp-footer">
        <p className="lp-footer__call">Prêt à remonter le temps ?</p>
        <a className="lp-btn" href="#/museum">
          {playLabel}
        </a>
        <p className="lp-footer__meta">Tempora, le Musée du Temps · Nuit de l’Info 2026 · modèles 3D CC0 Poly Haven</p>
      </footer>
    </main>
  );
}

function scrollTo(e: React.MouseEvent, id: string) {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView?.({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
