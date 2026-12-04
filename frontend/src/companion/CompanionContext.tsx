import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { REQUIRED_DISCOVERIES } from '../game/eras';
import { useGame } from '../game/GameContext';
import { discoveredInCurrentEra, nextStep } from '../game/progress';
import type { Era, Progress } from '../game/types';
import { askBackend } from '../lib/api';
import { logger } from '../lib/logger';
import { fallbackAnswer } from './fallbackBrain';
import { react, type Mood, type Situation, type Vars } from './reactions';
import { INSISTENT_DELAY_MS, loadSettings, saveSettings, shouldSpeak, type CompanionSettings } from './settings';

export interface ChatMessage {
  id: number;
  from: 'tiko' | 'user';
  text: string;
  mood?: Mood;
  /** For copilot answers: did it come from the AI or the scripted fallback? */
  source?: 'ai' | 'fallback';
}

interface CompanionValue {
  settings: CompanionSettings;
  updateSettings: (patch: Partial<CompanionSettings>) => void;
  say: (situation: Situation, vars?: Vars) => void;
  /** `inline`: the answer is shown by the caller (e.g. the invention panel), not in the corner bubble. */
  ask: (question: string, exhibitId?: string, opts?: { inline?: boolean }) => Promise<void>;
  hint: () => void;
  dismiss: () => void;
  messages: ChatMessage[];
  bubble: ChatMessage | null;
  mood: Mood;
  busy: boolean;
  aiCalls: number;
  /** Exhibit the player is currently examining: sent as context with questions. */
  focusExhibit: string | undefined;
  setFocusExhibit: (id: string | undefined) => void;
}

const CompanionContext = createContext<CompanionValue | null>(null);

export function hintFor(progress: Progress, era: Era): string {
  switch (nextStep(progress)) {
    case 'watch-intro':
      return "Regarde l'introduction, ou passe-la avec la touche Échap.";
    case 'play-arcade':
      return `La ${era.component.name} est coincée dans la borne d'arcade (lumière rose, mur de gauche). Gagne une partie de Casse-Temps !`;
    case 'take-exam':
      return `Prêt à quitter « ${era.name} » ? Va à la station de réparation au centre : elle t'interroge sur les inventions de la salle.`;
    case 'in-arcade':
      return 'Casse les technologies obsolètes et attrape 3 fragments dorés avec ta raquette. R remonte le temps !';
    case 'in-exam':
      return 'Réponds aux questions sur les inventions. Bloqué·e ? Ouvre l’indice : il vient de ton carnet de réparation.';
    case 'wait':
      return 'Accroche-toi, on voyage dans le temps !';
    case 'done':
      return "Mission accomplie ! Tu peux rejouer depuis l'accueil.";
    default: {
      const missing = REQUIRED_DISCOVERIES - discoveredInCurrentEra(progress);
      return `Examine encore ${missing} invention(s) de « ${era.name} » : chacune te donne un indice pour réparer le prototype. Les socles avec un losange flottant sont nouveaux.`;
    }
  }
}

function speak(text: string): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR';
    u.rate = 1.05;
    u.pitch = 1.4;
    window.speechSynthesis.speak(u);
  } catch {
    /* voice is a bonus; text is always displayed */
  }
}

let nextId = 1;

export function CompanionProvider({ children }: { children: ReactNode }) {
  const { progress, era } = useGame();
  const [settings, setSettings] = useState<CompanionSettings>(loadSettings);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [bubble, setBubble] = useState<ChatMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiCalls, setAiCalls] = useState(0);
  const [focusExhibit, setFocusExhibit] = useState<string | undefined>(undefined);
  const lastChatterAt = useRef(0);
  const lastActivityAt = useRef(Date.now());
  const lastIdleAt = useRef(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const push = useCallback((msg: Omit<ChatMessage, 'id'>, inline = false) => {
    const full = { ...msg, id: nextId++ };
    setMessages((prev) => [...prev.slice(-29), full]);
    if (full.from === 'tiko' && !inline) {
      setBubble(full);
      if (settingsRef.current.voice && !settingsRef.current.muted) speak(full.text);
    }
    return full;
  }, []);

  const updateSettings = useCallback((patch: Partial<CompanionSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      if (next.muted) setBubble(null);
      return next;
    });
  }, []);

  const say = useCallback(
    (situation: Situation, vars: Vars = {}) => {
      const reaction = react(situation, vars);
      const now = Date.now();
      if (!shouldSpeak(settingsRef.current, reaction.priority, lastChatterAt.current, now)) return;
      if (reaction.priority === 'chatter') lastChatterAt.current = now;
      push({ from: 'tiko', text: reaction.text, mood: reaction.mood });
    },
    [push],
  );

  const hint = useCallback(() => {
    // An explicit request for help always answers, even in essential mode (but not when muted).
    if (settingsRef.current.muted) return;
    const r = react('hint', { hint: hintFor(progress, era) });
    push({ from: 'tiko', text: r.text, mood: r.mood });
  }, [progress, era, push]);

  const ask = useCallback(
    async (question: string, explicitExhibit?: string, opts?: { inline?: boolean }) => {
      const inline = opts?.inline ?? false;
      const exhibitId = explicitExhibit ?? focusExhibit;
      const q = question.trim();
      if (!q) return;
      push({ from: 'user', text: q });
      setBusy(true);
      try {
        if (progress.aiEnabled) {
          try {
            const res = await askBackend({ question: q, era: era.id, context: exhibitId });
            setAiCalls((n) => n + (res.calls ?? 1));
            push({ from: 'tiko', text: res.answer, mood: 'thinking', source: res.usedAI ? 'ai' : 'fallback' }, inline);
            return;
          } catch {
            /* logged in askBackend — fall through to degraded mode */
          }
        }
        push({ from: 'tiko', text: fallbackAnswer(q, era.id, exhibitId), mood: 'thinking', source: 'fallback' }, inline);
      } catch (err) {
        logger.error('frontend.companion', 'Companion failed to answer', { error: String(err) });
      } finally {
        setBusy(false);
      }
    },
    [progress.aiEnabled, era.id, push, focusExhibit],
  );

  // Track activity for idle / insistent hints.
  useEffect(() => {
    const onActivity = () => {
      lastActivityAt.current = Date.now();
    };
    window.addEventListener('keydown', onActivity);
    window.addEventListener('pointerdown', onActivity);
    return () => {
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('pointerdown', onActivity);
    };
  }, []);

  useEffect(() => {
    if (progress.phase !== 'explore') return;
    const timer = setInterval(() => {
      const now = Date.now();
      const s = settingsRef.current;
      const idleFor = now - lastActivityAt.current;
      const sinceLast = now - lastIdleAt.current;
      if (s.muted) return;
      if (s.insistent && idleFor > INSISTENT_DELAY_MS && sinceLast > INSISTENT_DELAY_MS) {
        lastIdleAt.current = now;
        const r = react('idle', { hint: hintFor(progress, era) });
        push({ from: 'tiko', text: r.text, mood: r.mood });
      } else if (!s.insistent && idleFor > 2 * INSISTENT_DELAY_MS && sinceLast > 2 * INSISTENT_DELAY_MS) {
        lastIdleAt.current = now;
        say('idle', { hint: hintFor(progress, era) });
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [progress, era, push, say]);

  const value = useMemo<CompanionValue>(
    () => ({
      settings,
      updateSettings,
      say,
      ask,
      hint,
      dismiss: () => setBubble(null),
      messages,
      bubble: settings.muted ? null : bubble,
      mood: bubble?.mood ?? 'neutral',
      busy,
      aiCalls,
      focusExhibit,
      setFocusExhibit,
    }),
    [settings, updateSettings, say, ask, hint, messages, bubble, busy, aiCalls, focusExhibit],
  );

  return <CompanionContext.Provider value={value}>{children}</CompanionContext.Provider>;
}

export function useCompanion(): CompanionValue {
  const ctx = useContext(CompanionContext);
  if (!ctx) throw new Error('useCompanion must be used inside <CompanionProvider>');
  return ctx;
}
