import { useEffect, useRef, useState, type FormEvent } from 'react';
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
  const [question, setQuestion] = useState('');
  const askedFrom = useRef<number | null>(null);
  const answers = askedFrom.current === null ? [] : c.messages.filter((m) => m.id > (askedFrom.current as number));

  const ask = (q: string) => {
    if (!q.trim()) return;
    if (askedFrom.current === null) askedFrom.current = c.messages.length ? c.messages[c.messages.length - 1].id : 0;
    void c.ask(q, exhibit.id, { inline: true });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    ask(question);
    setQuestion('');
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
        <div className="ask__chips">
          {exhibit.suggestions.map((s) => (
            <button key={s} type="button" className="chip" onClick={() => ask(s)} disabled={c.busy}>
              {s}
            </button>
          ))}
        </div>
        <form className="ask__form" onSubmit={submit}>
          <label htmlFor="ask-exhibit" className="sr-only">
            Ta question sur {exhibit.title}
          </label>
          <input id="ask-exhibit" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ta question…" maxLength={300} autoComplete="off" />
          <button type="submit" className="btn btn--primary" disabled={c.busy || !question.trim()}>
            Demander
          </button>
        </form>
        {answers.length > 0 && (
          <ol className="ask__log" aria-live="polite">
            {answers.map((m) => (
              <li key={m.id} className={`chat-msg chat-msg--${m.from}`}>
                <span className="sr-only">{m.from === 'tiko' ? 'Tiko' : 'Toi'} : </span>
                {m.text}
                {m.source && <span className={`badge badge--${m.source}`}>{m.source === 'ai' ? 'IA' : 'scripté'}</span>}
              </li>
            ))}
            {c.busy && <li className="chat-msg chat-msg--tiko chat-msg--busy">Tiko réfléchit…</li>}
          </ol>
        )}
      </section>

      <div className="exhibit__actions">
        <button type="button" className="btn" onClick={onClose}>
          Retour au musée
        </button>
      </div>
    </Modal>
  );
}
