import { useEffect, useState } from 'react';
import { useCompanion } from '../companion/CompanionContext';
import { Tiko } from '../companion/Tiko';
import type { Field, Innovation } from '../game/types';
import { useReducedMotion } from '../lib/useReducedMotion';
import { Modal } from './Modal';
import { ObjectTurntable } from './Specimen';

const FIELD_ICON: Record<Field, string> = {
  Communication: '📡',
  Médecine: '🧬',
  IA: '🧠',
  Transport: '🚀',
  Environnement: '🌍',
  Énergie: '⚡',
  Science: '🔬',
};

/** Typewriter text (instant under reduced motion). The full text is always available to screen readers. */
function useTyped(text: string, reduced: boolean): string {
  const [n, setN] = useState(reduced ? text.length : 0);
  useEffect(() => {
    if (reduced) {
      setN(text.length);
      return;
    }
    setN(0);
    const t = setInterval(() => setN((v) => (v >= text.length ? v : v + 2)), 16);
    return () => clearInterval(t);
  }, [text, reduced]);
  return text.slice(0, n);
}

/** Tiko presents an invention, hands over a repair clue, and answers questions about it. */
export function ExhibitPanel({ exhibit, accent, onClose }: { exhibit: Innovation; accent?: string; onClose: () => void }) {
  const c = useCompanion();
  const reduced = useReducedMotion();
  const typed = useTyped(exhibit.summary, reduced);
  /** Hand the question over to the conversation docked next to Tiko. */
  const talk = (question?: string) => {
    onClose();
    c.openConversation({ exhibitId: exhibit.id, question });
  };

  return (
    <Modal title={exhibit.title} kicker={`${exhibit.year} · ${exhibit.field}`} accent={accent} onClose={onClose} wide>
      <div className="exhibit-intro">
        <ObjectTurntable exhibit={exhibit} key={exhibit.id} />
        <div className="present">
          <div className="present__tiko" aria-hidden="true">
            <Tiko mood="happy" size={74} animated={!reduced} />
          </div>
          <div className="present__speech">
            <p className="present__who">
              Tiko présente <span aria-hidden="true">{FIELD_ICON[exhibit.field]}</span>
              {exhibit.speculative && <span className="tag tag--spec">Futur imaginé</span>}
            </p>
            <p className="present__text" aria-hidden="true">
              {typed}
              {typed.length < exhibit.summary.length && <span className="caret" />}
            </p>
            <p className="sr-only">{exhibit.summary}</p>
          </div>
        </div>
      </div>

      <div className="exhibit__grid">
        <section className="exhibit__impact">
          <h3>Pourquoi ça compte</h3>
          <p>{exhibit.impact}</p>
          {exhibit.id === 'smart-city' && <a href="https://docs.fcc.gov/public/attachments/DA-26-113A1.pdf" target="_blank" rel="noreferrer">Lire l’avis de la FCC (PDF)</a>}
        </section>
        <section className="clue-card" aria-label="Indice de réparation">
          <h3>
            <span aria-hidden="true">⚙</span> Indice de réparation
          </h3>
          <p>{exhibit.clue}</p>
          <small>Ajouté à ton carnet (touche C)</small>
        </section>
      </div>

      <section className="ask" aria-label="Questions à Tiko">
        <h3>Pose une question à Tiko</h3>
        <p className="ask__lead">Tiko est juste à côté de toi : la conversation continue près de lui, devant l’invention.</p>
        <div className="ask__chips">
          {exhibit.suggestions.map((s) => (
            <button key={s} type="button" className="chip" onClick={() => talk(s)}>
              {s}
            </button>
          ))}
          <button type="button" className="chip chip--talk" onClick={() => talk()}>
            Discuter avec Tiko <kbd>T</kbd>
          </button>
        </div>
      </section>

      <div className="exhibit__actions">
        <button type="button" className="btn" onClick={onClose}>
          Retour au musée
        </button>
      </div>
    </Modal>
  );
}
