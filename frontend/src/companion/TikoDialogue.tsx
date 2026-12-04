import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { findExhibit } from '../game/eras';
import { useGame } from '../game/GameContext';
import { audio } from '../lib/audio';
import { useReducedMotion } from '../lib/useReducedMotion';
import { useCompanion, type ChatMessage } from './CompanionContext';
import { Tiko } from './Tiko';

const GENERAL_CHOICES = ['Que dois-je faire maintenant ?', 'Qu’est-ce qui ne va pas avec le prototype ?', 'Raconte-moi cette salle.'];

export type ScreenPoint = { x: number; y: number; visible: boolean } | null;

/** How long a line stays on screen: enough to read it (≈ 15 characters per second), then it fades. */
export function readingMs(text: string): number {
  return Math.min(16000, Math.max(3500, 1800 + text.length * 65));
}

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

/** Typewriter reveal (instant under reduced motion); the full text is always given to screen readers. */
function useTyped(text: string, reduced: boolean): string {
  const [n, setN] = useState(reduced ? text.length : 0);
  useEffect(() => {
    if (reduced) {
      setN(text.length);
      return;
    }
    setN(0);
    const t = setInterval(() => setN((v) => (v >= text.length ? v : v + 2)), 18);
    return () => clearInterval(t);
  }, [text, reduced]);
  return text.slice(0, n);
}

/** The comic speech bubble in front of Tiko's face. */
function ComicBubble({ msg, thinking, interactive }: { msg: ChatMessage | null; thinking: boolean; interactive: boolean }) {
  const c = useCompanion();
  const reduced = useReducedMotion();
  const typed = useTyped(msg?.text ?? '', reduced);
  if (!msg && !thinking) return null;
  return (
    <div className={`comic ${thinking ? 'comic--thinking' : ''}`}>
      {thinking ? (
        <p className="comic__dots" aria-label="Tiko réfléchit">
          <span />
          <span />
          <span />
        </p>
      ) : (
        msg && (
          <>
            <p className="comic__text" aria-hidden="true">
              {typed}
            </p>
            <p className="sr-only">Tiko : {msg.text}</p>
            {interactive && msg.answerId && (
              <div className="comic__meta">
                {(
                  <span className="comic__rate" role="group" aria-label="Cette réponse t’a aidé ?">
                    <button type="button" aria-label="Utile" aria-pressed={msg.rating === 'up'} disabled={!!msg.rating} onClick={() => c.rate(msg.id, 'up')}>
                      <span aria-hidden="true">👍</span>
                    </button>
                    <button type="button" aria-label="Pas utile" aria-pressed={msg.rating === 'down'} disabled={!!msg.rating} onClick={() => c.rate(msg.id, 'down')}>
                      <span aria-hidden="true">👎</span>
                    </button>
                  </span>
                )}
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}

/**
 * Game-style dialogue with Tiko (défis A + B): his lines appear in a comic bubble in front of
 * his face (anchored to the 3D robot when `anchor` is given), the player answers from a
 * dialogue bar at the bottom: numbered choices about what they look at, or free text.
 * `variant="page"` shows a 2D Tiko with the same bubble, for the home and copilot pages.
 */
export function TikoDialogue({ subjectId, variant = 'world', anchor }: { subjectId?: string; variant?: 'world' | 'page'; anchor?: () => ScreenPoint }) {
  const c = useCompanion();
  const { progress, dispatch } = useGame();
  const reducedMotion = useReducedMotion();
  const [question, setQuestion] = useState('');
  const [panel, setPanel] = useState<'none' | 'settings' | 'journal'>('none');
  const inputRef = useRef<HTMLInputElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const ids = { input: useId(), settings: useId(), journal: useId() };
  const open = variant === 'page' || c.conversationOpen;
  const subject = subjectId ? findExhibit(subjectId) : undefined;
  const choices = (subject ? subject.suggestions : GENERAL_CHOICES).slice(0, 3);
  const lastTiko = [...c.messages].reverse().find((m) => m.from === 'tiko') ?? null;
  const lastPlayer = [...c.messages].reverse().find((m) => m.from === 'user') ?? null;
  const bubbleMsg = open ? lastTiko : c.bubble;
  // A line disappears once it has been read; the journal keeps the whole conversation.
  const [readId, setReadId] = useState<number | null>(null);
  useEffect(() => {
    if (!bubbleMsg || c.busy) return;
    const t = setTimeout(() => setReadId(bubbleMsg.id), readingMs(bubbleMsg.text));
    return () => clearTimeout(t);
  }, [bubbleMsg, c.busy]);
  const unread = !!bubbleMsg && bubbleMsg.id !== readId;
  const showBubble = !c.settings.muted && (unread || (open && c.busy));
  // Tiko's voice: robot blips each time a new line appears (no-op while sound is off).
  const voiced = useRef<number | null>(null);
  useEffect(() => {
    if (!bubbleMsg || c.settings.muted || voiced.current === bubbleMsg.id) return;
    voiced.current = bubbleMsg.id;
    audio.speak(bubbleMsg.text);
  }, [bubbleMsg, c.settings.muted]);

  const send = (text: string) => {
    const q = text.trim();
    if (!q || c.busy) return;
    void c.ask(q, subjectId);
  };

  // Keep the bubble in front of the 3D Tiko's face, every frame, without re-rendering React.
  useEffect(() => {
    if (variant !== 'world' || !anchor) return;
    let raf = 0;
    const loop = () => {
      const el = bubbleRef.current;
      const p = anchor();
      if (el) {
        if (p && p.visible) {
          // Keep the whole bubble on screen and above the dialogue bar; the tail still aims at the face.
          const h = el.offsetHeight;
          const bar = document.querySelector('.dialog-bar')?.getBoundingClientRect().top ?? window.innerHeight;
          const maxTop = Math.max(12, Math.min(window.innerHeight, bar) - h - 16);
          const top = Math.min(Math.max(12, p.y - h * 0.6), maxTop);
          el.style.left = `${Math.round(p.x)}px`;
          el.style.top = `${Math.round(top)}px`;
          el.style.setProperty('--tail-y', `${Math.round(Math.min(Math.max(p.y - top, 24), h - 24))}px`);
          el.classList.remove('comic-anchor--parked');
        } else el.classList.add('comic-anchor--parked');
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [anchor, variant]);

  // Keyboard: T talks, H hint, M mute, 1-3 pick a choice, Escape closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (variant === 'world' && e.key === 'Escape' && c.conversationOpen) {
        e.preventDefault();
        c.closeConversation();
        return;
      }
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (variant === 'world' && k === 't' && !c.conversationOpen) {
        e.preventDefault();
        c.openConversation({ exhibitId: subjectId });
      } else if (k === 'h') c.hint();
      else if (k === 'm') c.updateSettings({ muted: !c.settings.muted });
      else if (open && /^[1-3]$/.test(k) && choices[Number(k) - 1]) send(choices[Number(k) - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (open && variant === 'world') setTimeout(() => inputRef.current?.focus(), 0);
  }, [open, variant]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(question);
    setQuestion('');
  };

  const bubble = (
    <div className="comic-live" aria-live="polite" aria-atomic="true" role="status">
      {showBubble && <ComicBubble key={open && c.busy ? 'thinking' : bubbleMsg?.id} msg={bubbleMsg} thinking={open && c.busy} interactive={open} />}
    </div>
  );

  return (
    <div className={`dialogue dialogue--${variant} ${open ? 'dialogue--open' : ''}`}>
      {variant === 'world' ? (
        <div ref={bubbleRef} className="comic-anchor comic-anchor--parked">
          {bubble}
        </div>
      ) : (
        <div className="dialogue__stage">
          <div className="dialogue__tiko" aria-hidden="true">
            <Tiko mood={c.busy ? 'thinking' : c.mood} size={150} animated={!reducedMotion} />
          </div>
          <div className="dialogue__stage-bubble">{bubble}</div>
        </div>
      )}

      {open && (
        <section className="dialog-bar" aria-label="Dialogue avec Tiko">
          {lastPlayer && (
            <p className="dialog-bar__you">
              <span>Toi</span> {lastPlayer.text}
            </p>
          )}
          <div className="dialog-bar__frame">
            <div className="dialog-bar__name">
              <strong>Tiko</strong>
              {c.busy && <small>réfléchit…</small>}
            </div>
            <div className="dialog-bar__body">
              {subject && (
                <p className="dialog-bar__subject">
                  Tu regardes <strong>{subject.title}</strong> · {subject.year}
                </p>
              )}
              <ol className="dialog-bar__choices" aria-label="Réponses proposées">
                {choices.map((s, i) => (
                  <li key={s}>
                    <button type="button" disabled={c.busy} onClick={() => send(s)}>
                      <kbd>{i + 1}</kbd> {s}
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" disabled={c.busy} onClick={c.hint}>
                    <kbd>H</kbd> Un indice
                  </button>
                </li>
              </ol>
              <form className="dialog-bar__form" onSubmit={submit}>
                <label htmlFor={ids.input} className="sr-only">
                  Ta question pour Tiko
                </label>
                <input
                  id={ids.input}
                  ref={inputRef}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={subject ? `Dis quelque chose à Tiko sur ${subject.title}…` : 'Dis quelque chose à Tiko…'}
                  maxLength={500}
                  autoComplete="off"
                />
                <button type="submit" className="btn btn--primary" disabled={c.busy || !question.trim()}>
                  Dire
                </button>
              </form>
            </div>
            <div className="dialog-bar__tools">
              <button type="button" aria-label="Réglages de Tiko" aria-expanded={panel === 'settings'} aria-controls={ids.settings} onClick={() => setPanel((p) => (p === 'settings' ? 'none' : 'settings'))}>
                <span aria-hidden="true">⚙</span>
              </button>
              <button type="button" aria-label="Journal de la conversation" aria-expanded={panel === 'journal'} aria-controls={ids.journal} onClick={() => setPanel((p) => (p === 'journal' ? 'none' : 'journal'))}>
                <span aria-hidden="true">☰</span>
              </button>
              {variant === 'world' && (
                <button type="button" aria-label="Fermer le dialogue (Échap)" onClick={c.closeConversation}>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
          </div>

          {panel === 'settings' && (
            <fieldset id={ids.settings} className="dialog-bar__panel">
              <legend>Réglages de Tiko (mémorisés)</legend>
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
                Réponses intelligentes
              </label>
            </fieldset>
          )}
          {panel === 'journal' && (
            <ol id={ids.journal} className="dialog-bar__panel dialog-bar__journal" aria-label="Journal de la conversation">
              {c.messages.length === 0 && <li className="dialog-bar__empty">Rien encore. Pose-moi une question !</li>}
              {c.messages.map((m) => (
                <li key={m.id} className={`journal__line journal__line--${m.from}`}>
                  <strong>{m.from === 'tiko' ? 'Tiko' : 'Toi'}</strong> {m.text}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
