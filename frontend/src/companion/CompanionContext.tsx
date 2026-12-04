import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ERAS, REQUIRED_DISCOVERIES, findExhibit } from '../game/eras';
import { useGame } from '../game/GameContext';
import { discoveredInCurrentEra, nextStep } from '../game/progress';
import type { Era, Progress } from '../game/types';
import { askCompanion, buildAskRequest, sendFeedback, type AnswerSource, type AskIntent, type ChatTurn, type FeedbackRating } from '../lib/ai';
import { logger } from '../lib/logger';
import { fallbackAnswer, offTopicAnswer } from './fallbackBrain';
import { react, type Mood, type Situation, type Vars } from './reactions';
import { INSISTENT_DELAY_MS, loadSettings, saveSettings, shouldSpeak, type CompanionSettings } from './settings';

export interface ChatMessage {
  id: number;
  from: 'tiko' | 'user';
  text: string;
  mood?: Mood;
  /** Answers only: live model, scripted brain, or a guardrail refusal. */
  source?: AnswerSource;
  /** Answers only: the companion's own statement of its limits. */
  uncertainty?: string;
  /** Backend interaction id, for 👍/👎 feedback. */
  answerId?: string;
  rating?: FeedbackRating;
  /** What the player was looking at when asking. */
  about?: string;
}

export interface AskOptions {
  intent?: AskIntent;
}

interface CompanionValue {
  settings: CompanionSettings;
  updateSettings: (patch: Partial<CompanionSettings>) => void;
  say: (situation: Situation, vars?: Vars) => void;
  ask: (question: string, exhibitId?: string, opts?: AskOptions) => Promise<void>;
  /** 👍 / 👎 on one answer. */
  rate: (messageId: number, rating: FeedbackRating) => void;
  /** The conversation dock next to Tiko. */
  conversationOpen: boolean;
  openConversation: (opts?: { exhibitId?: string; question?: string }) => void;
  closeConversation: () => void;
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

/** Game context sent with a question (≤ 500 chars): room, repairs, what the player looks at. */
export const TIKO_RULE =
  'Réponds en français, en 2 ou 3 phrases simples. Parle seulement des inventions du musée et de la réparation du prototype ; pas de blagues ni d’autres sujets.';

export function contextFor(progress: Progress, era: Era, exhibitId?: string): string {
  const x = exhibitId ? findExhibit(exhibitId) : undefined;
  // Rules first: the context is clipped to 500 characters by the client.
  if (x) {
    return [
      TIKO_RULE,
      // Future rooms are told from 2046: how it was built, as museum history.
      x.speculative ? 'Raconte comment elle a été créée, comme un fait historique vu de 2046.' : '',
      `Le joueur regarde : ${x.title} (${x.year}).`,
      // The museum's own card, so the model answers with our facts, not from memory.
      `Fiche du musée : ${x.summary}`,
    ]
      .filter(Boolean)
      .join(' ');
  }
  return [
    TIKO_RULE,
    `Salle « ${era.name} » (${era.years}).`,
    `Composants réparés : ${progress.componentsEarned.length}/${ERAS.length}.`,
    `Inventions examinées ici : ${discoveredInCurrentEra(progress)}/${era.exhibits.length}.`,
  ].join(' ');
}

/** Last turns of the conversation, in the backend's vocabulary. */
export function historyFrom(messages: ChatMessage[]): ChatTurn[] {
  return messages.slice(-6).map((m) => ({ role: m.from === 'user' ? 'player' : 'companion', text: m.text }));
}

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
  const [conversationOpen, setConversationOpen] = useState(false);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const lastChatterAt = useRef(0);
  const lastActivityAt = useRef(Date.now());
  const lastIdleAt = useRef(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const push = useCallback((msg: Omit<ChatMessage, 'id'>) => {
    const full = { ...msg, id: nextId++ };
    setMessages((prev) => [...prev.slice(-39), full]);
    if (full.from === 'tiko') {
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
    async (question: string, explicitExhibit?: string, opts?: AskOptions) => {
      const exhibitId = explicitExhibit ?? focusExhibit;
      const q = question.trim();
      if (!q) return;
      const about = exhibitId ? findExhibit(exhibitId)?.title : undefined;
      const history = historyFrom(messagesRef.current);
      push({ from: 'user', text: q, about });
      // Tiko is a museum guide: jokes and other topics never reach the AI.
      const offTopic = offTopicAnswer(q, about ?? era.exhibits[0].title);
      if (offTopic) {
        push({ from: 'tiko', text: offTopic, mood: 'thinking', source: 'refused' });
        return;
      }
      setBusy(true);
      try {
        if (progress.aiEnabled) {
          try {
            const res = await askCompanion(
              buildAskRequest({ question: q, era: era.id, intent: opts?.intent ?? 'explain', context: contextFor(progress, era, exhibitId), history }),
            );
            setAiCalls((n) => n + (res.calls ?? 0));
            // The server's own scripted answer is generic: the museum card says it better.
            if (res.source === 'fallback') throw new Error('server fallback');
            push({ from: 'tiko', text: res.answer, mood: res.source === 'refused' ? 'worried' : 'thinking', source: res.source, uncertainty: res.uncertainty, answerId: res.id });
            return;
          } catch {
            /* logged in askCompanion — fall through to degraded mode */
          }
        }
        push({
          from: 'tiko',
          text: fallbackAnswer(q, era.id, exhibitId),
          mood: 'thinking',
          source: 'fallback',
          uncertainty: 'Mode dégradé : réponse tirée des fiches du musée, sans IA.',
        });
      } catch (err) {
        logger.error('frontend.companion', 'Companion failed to answer', { error: String(err) });
      } finally {
        setBusy(false);
      }
    },
    [progress, era, push, focusExhibit],
  );

  const rate = useCallback((messageId: number, rating: FeedbackRating) => {
    const msg = messagesRef.current.find((m) => m.id === messageId);
    if (!msg || msg.rating) return;
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, rating } : m)));
    if (msg.answerId) void sendFeedback(msg.answerId, rating);
  }, []);

  const openConversation = useCallback(
    (opts?: { exhibitId?: string; question?: string }) => {
      if (opts) setFocusExhibit(opts.exhibitId);
      setConversationOpen(true);
      if (opts?.question) void ask(opts.question, opts.exhibitId);
    },
    [ask],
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
      rate,
      conversationOpen,
      openConversation,
      closeConversation: () => setConversationOpen(false),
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
    [settings, updateSettings, say, ask, rate, conversationOpen, openConversation, hint, messages, bubble, busy, aiCalls, focusExhibit],
  );

  return <CompanionContext.Provider value={value}>{children}</CompanionContext.Provider>;
}

export function useCompanion(): CompanionValue {
  const ctx = useContext(CompanionContext);
  if (!ctx) throw new Error('useCompanion must be used inside <CompanionProvider>');
  return ctx;
}
