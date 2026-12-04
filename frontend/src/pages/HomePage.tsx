import { useCompanion } from '../companion/CompanionContext';
import { Tiko } from '../companion/Tiko';
import { ALL_EXHIBITS, ERAS } from '../game/eras';
import { useGame } from '../game/GameContext';
import { useReducedMotion } from '../lib/useReducedMotion';
import { visualFor } from '../scenes/eraConfig';
import { ClockDial } from './ClockDial';
import { JURY_QUERIES } from './copilotInfo';
import { HeroCanvas } from './HeroCanvas';

const CHAPTERS = [
  { n: 'I', title: "L'accident", text: "2046. Tu es le premier à tester le prototype temporel. Il s'emballe entre tes mains. Un éclair — et Tiko, ton robot, est emporté avec toi." },
  { n: 'II', title: 'Le musée', text: "2006. Même pièce, autre monde. Elle s'est changée en musée : chaque salle expose les inventions d'une décennie." },
  { n: 'III', title: 'Le retour', text: "Examine les inventions, récolte leurs indices, joue à la borne d'arcade, réussis chaque contrôle de sortie… et rentre en 2046." },
];

const FEATURES = [
  { icon: '🏛', title: '4 salles, 20 inventions', text: "Du smartphone à la fusion : chaque invention est présentée par Tiko et te donne un indice pour réparer le prototype." },
  { icon: '🕹', title: 'Casse-Temps', text: "Une vraie borne d'arcade dans la salle de 2006 : casse les technologies obsolètes et attrape les fragments dorés." },
  { icon: '🤖', title: 'Un copilote responsable', text: 'Tiko flotte à tes côtés, répond à tes questions et reste transparent sur ses limites. Il marche même sans IA.' },
  { icon: '♿', title: 'Pour tout le monde', text: 'Jouable au clavier, lisible sans le son, animations réduites sur demande, vue 2.5D si la 3D ne passe pas.' },
];

export function HomePage() {
  const { progress, era, dispatch } = useGame();
  const companion = useCompanion();
  const reducedMotion = useReducedMotion();
  const started = progress.phase !== 'intro' || progress.discovered.length > 0;
  const continuing = started && progress.phase !== 'finished';
  const ticker = ALL_EXHIBITS.map((x) => `${x.year.replace('≈ ', '')} · ${x.title}`);

  return (
    <main id="main" tabIndex={-1} className="landing">
      <section className="hero">
        <HeroCanvas reducedMotion={reducedMotion} />
        <nav className="topnav" aria-label="Navigation principale">
          <a href="#/" className="brand">
            <span className="brand__mark" aria-hidden="true" />
            Tempora
          </a>
          <div className="topnav__links">
            <a href="#histoire" onClick={(e) => scrollTo(e, 'histoire')}>
              L'histoire
            </a>
            <a href="#salles" onClick={(e) => scrollTo(e, 'salles')}>
              Les salles
            </a>
            <a href="#tiko" onClick={(e) => scrollTo(e, 'tiko')}>
              Tiko
            </a>
            <a href="#/copilot">Transparence IA</a>
            <a href="#/museum" className="topnav__cta">
              Essayer
            </a>
          </div>
        </nav>
        <div className="hero__content">
          <p className="eyebrow">Musée du Temps · Nuit de l'Info 2026</p>
          <h1 className="hero__title">
            Tempora
            <span>Quarante ans d'inventions. Un seul chemin pour rentrer.</span>
          </h1>
          <p className="hero__pitch">
            Ton prototype temporel t'a projeté en <strong>2006</strong>. Traverse quatre salles d'inventions réelles et imaginées, comprends
            comment elles ont façonné le monde… et répare la machine pour revenir en <strong>2046</strong>.
          </p>
          <div className="hero__cta">
            <a className="btn btn--brass btn--hero" href="#/museum">
              <span>{continuing ? `Reprendre · ${era.name}` : 'Essayer'}</span>
              <span aria-hidden="true">→</span>
            </a>
            {started && (
              <button type="button" className="btn btn--ghost" onClick={() => dispatch({ type: 'RESET' })}>
                Recommencer depuis 2046
              </button>
            )}
          </div>
          <p className="hero__ticket">
            <span>Entrée libre</span>
            <span>≈ 15 min</span>
            <span>Clavier & souris</span>
            <span>Sans inscription</span>
          </p>
        </div>
        <div className="hero__visual" aria-hidden="true">
          <ClockDial reducedMotion={reducedMotion} />
          <div className="hero__tiko">
            <Tiko mood="happy" size={120} animated={!reducedMotion} />
          </div>
        </div>
      </section>

      <div className={`ticker ${reducedMotion ? 'ticker--static' : ''}`} aria-hidden="true">
        <div className="ticker__track">
          {[...ticker, ...ticker].map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </div>
      </div>

      <section id="histoire" className="section" aria-labelledby="histoire-title">
        <p className="eyebrow">L'histoire</p>
        <h2 id="histoire-title" className="section__title">
          Un aller simple pour 2006
        </h2>
        <ol className="chapters">
          {CHAPTERS.map((c) => (
            <li key={c.n} className="plaque">
              <span className="plaque__n">{c.n}</span>
              <h3>{c.title}</h3>
              <p>{c.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="salles" className="section" aria-labelledby="salles-title">
        <p className="eyebrow">Le parcours</p>
        <h2 id="salles-title" className="section__title">
          Quatre salles, quatre époques
        </h2>
        <ol className="rooms">
          {ERAS.map((e) => {
            const v = visualFor(e.id);
            const done = progress.componentsEarned.includes(e.component.id);
            return (
              <li key={e.id} className={`room-card ${done ? 'room-card--done' : ''}`} style={{ '--era': v.accent, '--era-bg': v.css } as React.CSSProperties}>
                <div className="room-card__art" aria-hidden="true">
                  <span>{e.startYear}</span>
                </div>
                <div className="room-card__body">
                  <p className="room-card__kicker">
                    {e.label} · {e.years}
                    {e.puzzle === 'breakout' && <span className="tag tag--arcade">Arcade</span>}
                    {e.startYear >= 2026 && <span className="tag tag--spec">Futur imaginé</span>}
                  </p>
                  <h3>{e.name}</h3>
                  <p>{e.tagline}</p>
                  <p className="room-card__comp">
                    <span aria-hidden="true">⚙</span> {e.component.name} {done && <em>· récupéré</em>}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="section" aria-labelledby="features-title">
        <p className="eyebrow">L'expérience</p>
        <h2 id="features-title" className="section__title">
          Jouer, comprendre, garder la main
        </h2>
        <ul className="features">
          {FEATURES.map((f) => (
            <li key={f.title} className="card">
              <span className="features__icon" aria-hidden="true">
                {f.icon}
              </span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="tiko" className="section tiko-section" aria-labelledby="copilot-title">
        <div className="tiko-section__mascot" aria-hidden="true">
          <Tiko mood="thinking" size={150} animated={!reducedMotion} />
        </div>
        <div>
          <p className="eyebrow">Ton guide</p>
          <h2 id="copilot-title" className="section__title">
            Tiko t'explique, te guide, te prévient
          </h2>
          <p>
            <strong>Son rôle précis :</strong> présenter les inventions du musée, répondre à tes questions, diagnostiquer le prototype et
            t'indiquer la prochaine étape. Il peut se tromper sur les dates, les salles 2026+ sont un futur imaginé, et il fonctionne aussi{' '}
            <strong>sans IA</strong>.
          </p>
          <p className="muted">Essaie une question (la réponse apparaît dans la bulle de Tiko, en bas à droite) :</p>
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
        </div>
      </section>

      <footer className="footer">
        <span className="footer__ornament" aria-hidden="true">
          ✦
        </span>
        <blockquote className="footer__quote">
          <p>« Pour revenir vers le futur, il faut d'abord comprendre comment on y est arrivé. »</p>
        </blockquote>
        <a className="btn btn--brass btn--hero" href="#/museum">
          <span>{continuing ? 'Reprendre le voyage' : 'Essayer Tempora'}</span>
          <span aria-hidden="true">→</span>
        </a>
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
