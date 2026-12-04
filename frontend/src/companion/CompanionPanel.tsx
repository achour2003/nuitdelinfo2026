import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useGame } from '../game/GameContext';
import { useReducedMotion } from '../lib/useReducedMotion';
import { useCompanion } from './CompanionContext';
import { Tiko } from './Tiko';

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

export function CompanionPanel() {
  const c = useCompanion();
  const { progress, dispatch } = useGame();
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [question, setQuestion] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLOListElement>(null);
  const ids = { panel: useId(), settings: useId() };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'h') {
        c.hint();
      } else if (k === 't') {
        e.preventDefault();
        setOpen(true);
        setTimeout(() => inputRef.current?.focus(), 0);
      } else if (k === 'm') {
        c.updateSettings({ muted: !c.settings.muted });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [c]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [c.messages.length, open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = question;
    setQuestion('');
    void c.ask(q);
  };

  const animated = !reducedMotion;

  return (
    <aside className={`companion ${open ? 'companion--open' : ''}`} aria-label="Tiko, ton robot compagnon">
      {/* The live region exists even when muted, so screen readers stay in sync with the visual bubble. */}
      <div className="companion__live" aria-live="polite" aria-atomic="true">
        {c.bubble && (
          <div className="bubble" role="status">
            <p>
              <strong>Tiko :</strong> {c.bubble.text}
            </p>
            {c.bubble.source && (
              <span className={`badge badge--${c.bubble.source}`}>
                {c.bubble.source === 'ai' ? 'Réponse IA' : 'Mode dégradé · réponse scriptée'}
              </span>
            )}
            <button type="button" className="bubble__close" onClick={c.dismiss} aria-label="Fermer le message de Tiko">
              ×
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        className="companion__avatar"
        aria-expanded={open}
        aria-controls={ids.panel}
        onClick={() => setOpen((o) => !o)}
        title="Ouvrir Tiko (T)"
      >
        <Tiko mood={c.settings.muted ? 'neutral' : c.mood} size={64} animated={animated && !c.settings.muted} />
        <span className="sr-only">{open ? 'Fermer' : 'Ouvrir'} le panneau de Tiko</span>
        {c.settings.muted && <span className="companion__muted" aria-hidden="true">🔇</span>}
      </button>

      {open && (
        <section id={ids.panel} className="companion__panel" aria-label="Discussion avec Tiko">
          <header className="companion__header">
            <h2>Tiko</h2>
            <p className="companion__disclaimer">
              Je peux me tromper, surtout sur les dates précises et sur le futur (imaginé). Vérifie les sources.{' '}
              <a href="#/copilot">Comment je fonctionne ?</a>
            </p>
          </header>

          <ol className="chat-log" ref={logRef} aria-label="Historique de la discussion">
            {c.messages.length === 0 && <li className="chat-log__empty">Pose-moi une question sur une invention !</li>}
            {c.messages.map((m) => (
              <li key={m.id} className={`chat-msg chat-msg--${m.from}`}>
                <span className="sr-only">{m.from === 'tiko' ? 'Tiko' : 'Toi'} : </span>
                {m.text}
                {m.source && <span className={`badge badge--${m.source}`}>{m.source === 'ai' ? 'IA' : 'scripté'}</span>}
              </li>
            ))}
            {c.busy && <li className="chat-msg chat-msg--tiko chat-msg--busy">Tiko réfléchit…</li>}
          </ol>

          <form className="chat-form" onSubmit={submit}>
            <label htmlFor={`${ids.panel}-q`} className="sr-only">
              Ta question pour Tiko
            </label>
            <input
              id={`${ids.panel}-q`}
              ref={inputRef}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ex. : C'est quoi CRISPR ?"
              maxLength={300}
              autoComplete="off"
            />
            <button type="submit" disabled={c.busy || !question.trim()}>
              Envoyer
            </button>
          </form>

          <div className="companion__actions">
            <button type="button" onClick={c.hint}>
              Indice <kbd>H</kbd>
            </button>
            <button type="button" aria-expanded={showSettings} aria-controls={ids.settings} onClick={() => setShowSettings((s) => !s)}>
              Réglages
            </button>
          </div>

          {showSettings && (
            <fieldset id={ids.settings} className="companion__settings">
              <legend>Réglages de Tiko (mémorisés)</legend>
              <label>
                <input type="checkbox" checked={c.settings.muted} onChange={(e) => c.updateSettings({ muted: e.target.checked })} />
                Rendre Tiko muet <kbd>M</kbd>
              </label>
              <div role="radiogroup" aria-label="Quantité de messages">
                <label>
                  <input
                    type="radio"
                    name="tiko-mode"
                    checked={c.settings.mode === 'full'}
                    onChange={() => c.updateSettings({ mode: 'full' })}
                  />
                  Tous les messages
                </label>
                <label>
                  <input
                    type="radio"
                    name="tiko-mode"
                    checked={c.settings.mode === 'essential'}
                    onChange={() => c.updateSettings({ mode: 'essential' })}
                  />
                  Seulement l'essentiel
                </label>
              </div>
              <label>
                Fréquence des commentaires
                <select
                  value={c.settings.frequency}
                  onChange={(e) => c.updateSettings({ frequency: e.target.value as 'low' | 'normal' | 'high' })}
                >
                  <option value="low">Rare</option>
                  <option value="normal">Normale</option>
                  <option value="high">Bavard</option>
                </select>
              </label>
              <label>
                <input type="checkbox" checked={c.settings.insistent} onChange={(e) => c.updateSettings({ insistent: e.target.checked })} />
                Mode insistant (me relance si je suis bloqué·e)
              </label>
              <label>
                <input type="checkbox" checked={c.settings.voice} onChange={(e) => c.updateSettings({ voice: e.target.checked })} />
                Voix de synthèse (optionnelle, tout reste écrit)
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
                IA activée (décocher = mode dégradé, réponses scriptées)
              </label>
              <p className="companion__stats">Appels IA cette session : {c.aiCalls}</p>
            </fieldset>
          )}
        </section>
      )}
    </aside>
  );
}
