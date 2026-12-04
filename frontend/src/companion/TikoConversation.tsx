import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { findExhibit } from '../game/eras';
import { useGame } from '../game/GameContext';
import { useReducedMotion } from '../lib/useReducedMotion';
import { useCompanion } from './CompanionContext';
import { Tiko } from './Tiko';

const SOURCE_LABEL = { ai: 'IA', fallback: 'Fiche du musée', refused: 'Garde-fou' } as const;

const GENERAL_SUGGESTIONS = ['Que dois-je faire maintenant ?', 'Qu’est-ce qui ne va pas avec le prototype ?', 'Raconte-moi cette salle.'];

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

/**
 * Conversation with Tiko, docked next to the 3D robot (défis A + B).
 * `subjectId` is what the player looks at: it frames the questions and the suggestions.
 * `variant="page"` renders it inline (home / copilot pages) instead of docked.
 */
export function TikoConversation({ subjectId, variant = 'dock' }: { subjectId?: string; variant?: 'dock' | 'page' }) {
  const c = useCompanion();
  const { progress, dispatch } = useGame();
  const reducedMotion = useReducedMotion();
  const [question, setQuestion] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLOListElement>(null);
  const ids = { title: useId(), settings: useId(), input: useId() };
  const open = variant === 'page' || c.conversationOpen;
  const subject = subjectId ? findExhibit(subjectId) : undefined;
  const suggestions = subject ? subject.suggestions : GENERAL_SUGGESTIONS;

  // Keyboard: T talks, H asks for a hint, M mutes, Escape closes the dock.
  useEffect(() => {
    if (variant === 'page') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && c.conversationOpen && document.activeElement && logRef.current?.closest('.talk')?.contains(document.activeElement)) {
        c.closeConversation();
        return;
      }
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 't') {
        e.preventDefault();
        c.openConversation({ exhibitId: subjectId });
        setTimeout(() => inputRef.current?.focus(), 0);
      } else if (k === 'h') c.hint();
      else if (k === 'm') c.updateSettings({ muted: !c.settings.muted });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [c, subjectId, variant]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [c.messages.length, open, c.busy]);

  useEffect(() => {
    if (open && variant === 'dock') setTimeout(() => inputRef.current?.focus(), 0);
  }, [open, variant]);

  const send = (text: string) => {
    const q = text.trim();
    if (!q || c.busy) return;
    void c.ask(q, subjectId);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(question);
    setQuestion('');
  };

  const mood = c.settings.muted ? 'neutral' : c.busy ? 'thinking' : c.mood;

  if (!open) {
    // Closed: Tiko's latest line as a speech bubble next to the robot, never covering the view.
    return (
      <div className="talk-bubble-zone" aria-live="polite" aria-atomic="true">
        {c.bubble && (
          <div className="talk-bubble" role="status">
            <p>{c.bubble.text}</p>
            <div className="talk-bubble__actions">
              <button type="button" className="btn btn--small" onClick={() => c.openConversation({ exhibitId: subjectId })}>
                Répondre <kbd>T</kbd>
              </button>
              <button type="button" className="talk-bubble__close" onClick={c.dismiss} aria-label="Fermer le message de Tiko">
                ×
              </button>
            </div>
          </div>
        )}
        <button type="button" className="talk-launch" onClick={() => c.openConversation({ exhibitId: subjectId })} aria-label="Parler à Tiko (touche T)">
          <Tiko mood={mood} size={42} animated={!reducedMotion && !c.settings.muted} />
          <span>
            Parler à Tiko <kbd>T</kbd>
          </span>
          {c.settings.muted && <span className="talk-launch__muted">muet</span>}
        </button>
      </div>
    );
  }

  return (
    <section className={`talk talk--${variant}`} aria-labelledby={ids.title}>
      <header className="talk__head">
        <div className="talk__avatar" aria-hidden="true">
          <Tiko mood={mood} size={52} animated={!reducedMotion && !c.settings.muted} />
        </div>
        <div className="talk__who">
          <h2 id={ids.title}>Tiko</h2>
          <p className="talk__status">{c.busy ? 'réfléchit…' : progress.aiEnabled ? 'IA via notre serveur' : 'mode dégradé · fiches du musée'}</p>
        </div>
        <button type="button" className="talk__icon" aria-expanded={showSettings} aria-controls={ids.settings} onClick={() => setShowSettings((v) => !v)} title="Réglages de Tiko" aria-label="Réglages de Tiko">
          <span aria-hidden="true">⚙</span>
        </button>
        {variant === 'dock' && (
          <button type="button" className="talk__icon" onClick={c.closeConversation} title="Fermer (Échap)" aria-label="Fermer la conversation">
            <span aria-hidden="true">×</span>
          </button>
        )}
      </header>

      {subject && (
        <p className="talk__subject">
          <span>Tu regardes</span> {subject.title} <em>· {subject.year}</em>
        </p>
      )}

      {showSettings && (
        <fieldset id={ids.settings} className="talk__settings">
          <legend>Réglages (mémorisés)</legend>
          <label>
            <input type="checkbox" checked={c.settings.muted} onChange={(e) => c.updateSettings({ muted: e.target.checked })} />
            Rendre Tiko muet <kbd>M</kbd>
          </label>
          <label>
            <input type="checkbox" checked={c.settings.mode === 'essential'} onChange={(e) => c.updateSettings({ mode: e.target.checked ? 'essential' : 'full' })} />
            Seulement l’essentiel
          </label>
          <label>
            Commentaires
            <select value={c.settings.frequency} onChange={(e) => c.updateSettings({ frequency: e.target.value as 'low' | 'normal' | 'high' })}>
              <option value="low">Rares</option>
              <option value="normal">Normaux</option>
              <option value="high">Bavard</option>
            </select>
          </label>
          <label>
            <input type="checkbox" checked={c.settings.insistent} onChange={(e) => c.updateSettings({ insistent: e.target.checked })} />
            Mode insistant (me relance si je bloque)
          </label>
          <label>
            <input type="checkbox" checked={c.settings.voice} onChange={(e) => c.updateSettings({ voice: e.target.checked })} />
            Voix de synthèse (tout reste écrit)
          </label>
          <label>
            <input
              type="checkbox"
              checked={progress.aiEnabled}
              onChange={(e) => {
                dispatch({ type: 'SET_AI', enabled: e.target.checked });
                if (!e.target.checked) c.say('aiOff');
              }}
            />
            IA activée (sinon : fiches du musée)
          </label>
          <p className="talk__stats">
            Appels IA cette session : {c.aiCalls} · <a href="#/copilot">Comment je fonctionne ?</a>
          </p>
        </fieldset>
      )}

      <ol className="talk__log" ref={logRef} aria-live="polite" aria-label="Conversation avec Tiko">
        {c.messages.length === 0 && (
          <li className="talk__empty">{subject ? `Pose-moi une question sur « ${subject.title} ».` : 'Vise une invention, puis demande-moi ce que tu veux.'}</li>
        )}
        {c.messages.map((m) => (
          <li key={m.id} className={`msg msg--${m.from}`}>
            <span className="sr-only">{m.from === 'tiko' ? 'Tiko' : 'Toi'} : </span>
            {m.about && m.from === 'user' && <span className="msg__about">à propos de {m.about}</span>}
            <p>{m.text}</p>
            {m.source && (
              <div className="msg__meta">
                <span className={`msg__source msg__source--${m.source}`}>{SOURCE_LABEL[m.source]}</span>
                {m.uncertainty && <span className="msg__limit">{m.uncertainty}</span>}
                {m.answerId && (
                  <span className="msg__rate" role="group" aria-label="Cette réponse t’a aidé ?">
                    <button type="button" aria-pressed={m.rating === 'up'} disabled={!!m.rating} onClick={() => c.rate(m.id, 'up')} title="Utile" aria-label="Utile">
                      <span aria-hidden="true">👍</span>
                    </button>
                    <button type="button" aria-pressed={m.rating === 'down'} disabled={!!m.rating} onClick={() => c.rate(m.id, 'down')} title="Pas utile" aria-label="Pas utile">
                      <span aria-hidden="true">👎</span>
                    </button>
                  </span>
                )}
              </div>
            )}
          </li>
        ))}
        {c.busy && (
          <li className="msg msg--tiko msg--typing" aria-label="Tiko écrit">
            <span />
            <span />
            <span />
          </li>
        )}
      </ol>

      <div className="talk__chips">
        {suggestions.map((s) => (
          <button key={s} type="button" className="chip" disabled={c.busy} onClick={() => send(s)}>
            {s}
          </button>
        ))}
        <button type="button" className="chip chip--hint" disabled={c.busy} onClick={c.hint}>
          Indice <kbd>H</kbd>
        </button>
      </div>

      <form className="talk__form" onSubmit={submit}>
        <label htmlFor={ids.input} className="sr-only">
          Ta question pour Tiko
        </label>
        <input
          id={ids.input}
          ref={inputRef}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={subject ? `Une question sur ${subject.title}…` : 'Écris à Tiko…'}
          maxLength={500}
          autoComplete="off"
        />
        <button type="submit" className="btn btn--primary" disabled={c.busy || !question.trim()}>
          Envoyer
        </button>
      </form>
      <p className="talk__disclaimer">Tiko peut se tromper, surtout sur les dates précises et le futur (imaginé).</p>
    </section>
  );
}
