import { useCompanion } from '../companion/CompanionContext';
import { Tiko } from '../companion/Tiko';
import { ERAS } from '../game/eras';
import { useGame } from '../game/GameContext';
import { useReducedMotion } from '../lib/useReducedMotion';
import { visualFor } from '../scenes/eraConfig';
import { JURY_QUERIES } from './copilotInfo';
import { HeroCanvas } from './HeroCanvas';

const STEPS = [
  { n: '01', title: "2046, l'accident", text: 'Premier testeur du prototype temporel, tu le vois s\'emballer entre tes mains. Un éclair. Tiko, ton robot, est aspiré avec toi.' },
  { n: '02', title: '2006, le musée', text: "Même pièce, autre monde. La pièce s'est changée en musée du temps : chaque salle expose les innovations d'une décennie." },
  { n: '03', title: 'Réparer, comprendre, rentrer', text: 'Examine les inventions, résous les épreuves, joue à la borne d\'arcade et récupère les 4 composants pour revenir en 2046.' },
];

const FEATURES = [
  { icon: '🕹', title: 'Casse-Temps', text: "Une borne d'arcade cachée dans la salle 2006 : casse les technologies obsolètes, attrape les fragments dorés, remonte le temps." },
  { icon: '🤖', title: 'Tiko, copilote responsable', text: 'Il flotte à tes côtés, explique, guide et prévient les erreurs. Transparent sur ses limites, il marche même sans IA.' },
  { icon: '♿', title: 'Accessible', text: 'Tout au clavier, lisible sans le son, animations réduites sur demande, vue 2.5D légère si la 3D ne passe pas.' },
];

export function HomePage() {
  const { progress, era, dispatch } = useGame();
  const companion = useCompanion();
  const reducedMotion = useReducedMotion();
  const started = progress.phase !== 'intro' || progress.discovered.length > 0;
  const continuing = started && progress.phase !== 'finished';

  return (
    <main id="main" tabIndex={-1} className="landing">
      <section className="hero">
        <HeroCanvas reducedMotion={reducedMotion} />
        <nav className="topnav" aria-label="Navigation principale">
          <a href="#/" className="brand">
            <span className="brand__mark" aria-hidden="true" />
            TEMPORA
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
          </div>
        </nav>
        <div className="hero__content">
          <p className="eyebrow">Nuit de l'Info 2026 · Escape game éducatif en 3D</p>
          <h1 className="hero__title">
            TEMPORA
            <span>Le Musée du Temps</span>
          </h1>
          <p className="hero__pitch">
            Un prototype qui s'emballe. Un robot qui te suit partout. Quarante ans d'innovations à traverser, de <strong>2006</strong> à{' '}
            <strong>2046</strong>, pour rentrer chez toi.
          </p>
          <div className="hero__cta">
            <a className="btn btn--primary btn--hero" href="#/museum">
              <span>{continuing ? `Continuer · ${era.years}` : 'Essayer'}</span>
              <span aria-hidden="true">→</span>
            </a>
            {started && (
              <button type="button" className="btn btn--ghost" onClick={() => dispatch({ type: 'RESET' })}>
                Recommencer depuis 2046
              </button>
            )}
          </div>
          <ul className="hero__facts" aria-label="En bref">
            <li>
              <strong>4</strong> salles
            </li>
            <li>
              <strong>20</strong> innovations
            </li>
            <li>
              <strong>1</strong> borne d'arcade
            </li>
            <li>
              <strong>0</strong> clé API dans ton navigateur
            </li>
          </ul>
        </div>
        <div className="hero__tiko" aria-hidden="true">
          <div className="hero__orbit" />
          <Tiko mood="happy" size={200} animated={!reducedMotion} />
        </div>
        <a className="hero__scroll" href="#histoire" onClick={(e) => scrollTo(e, 'histoire')}>
          <span className="sr-only">Découvrir l'histoire</span>
          <span aria-hidden="true">↓</span>
        </a>
      </section>

      <section id="histoire" className="section" aria-labelledby="histoire-title">
        <p className="eyebrow">L'histoire</p>
        <h2 id="histoire-title" className="section__title">
          Un aller simple pour 2006
        </h2>
        <ol className="steps">
          {STEPS.map((s) => (
            <li key={s.n} className="card">
              <span className="steps__n">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="salles" className="section" aria-labelledby="salles-title">
        <p className="eyebrow">Le parcours</p>
        <h2 id="salles-title" className="section__title">
          Quatre salles, quarante ans
        </h2>
        <ol className="eras">
          {ERAS.map((e) => {
            const v = visualFor(e.id);
            const done = progress.componentsEarned.includes(e.component.id);
            return (
              <li key={e.id} className={`era-card ${done ? 'era-card--done' : ''}`} style={{ '--era': v.accent, '--era-bg': v.css } as React.CSSProperties}>
                <div className="era-card__top">
                  <span>{e.label}</span>
                  {e.puzzle === 'breakout' && <span className="tag tag--arcade">Arcade</span>}
                  {e.startYear >= 2026 && <span className="tag tag--spec">Futur imaginé</span>}
                </div>
                <strong className="era-card__years">{e.years}</strong>
                <p>{e.tagline}</p>
                <p className="era-card__comp">
                  <span aria-hidden="true">⚙</span> {e.component.name} {done && <em>· récupéré</em>}
                </p>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="section" aria-labelledby="features-title">
        <p className="eyebrow">L'expérience</p>
        <h2 id="features-title" className="section__title">
          Pensé pour jouer, apprendre et garder la main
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
          <p className="eyebrow">Ton copilote</p>
          <h2 id="copilot-title" className="section__title">
            Tiko t'explique, te guide et te prévient
          </h2>
          <p>
            <strong>Son rôle précis :</strong> expliquer les innovations du musée, diagnostiquer le prototype et t'indiquer la prochaine étape.
            Il peut se tromper sur les dates, les salles 2026+ sont un futur imaginé, et il fonctionne aussi <strong>sans IA</strong>.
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
        <blockquote className="footer__quote">
          <p>« Pour revenir vers le futur, il faut d'abord comprendre comment on y est arrivé. »</p>
        </blockquote>
        <a className="btn btn--primary btn--hero" href="#/museum">
          <span>{continuing ? 'Reprendre le voyage' : 'Essayer TEMPORA'}</span>
          <span aria-hidden="true">→</span>
        </a>
        <p className="footer__meta">
          TEMPORA · Le Musée du Temps — Nuit de l'Info 2026 · <a href="#/copilot">Transparence IA</a>
        </p>
      </footer>
    </main>
  );
}

function scrollTo(e: React.MouseEvent, id: string) {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView?.({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
