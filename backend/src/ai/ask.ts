import type { AnswerSource, AskRequest, AskResponse } from '../../../shared/ai';
import { scriptedEngine } from '../engine/scripted';
import type { AiEngine, GenerateInput } from '../engine/types';
import {
  guardGrounding,
  guardInput,
  guardOutput,
  guardUnsafe,
  hasSpecifics,
  smallTalk,
  verifyAnswer,
} from '../guardrails/guardrails';
import { retrieve } from '../rag/retriever';
import { COMPONENT, FALLBACK_UNCERTAINTY, missionState } from './fallbacks';
import { INNOVATIONS } from './innovations';
import { AI_COMPONENT, type AiLogger } from './log';

/** The uncertainty line tells the player which case they are in. */
const NOTE = {
  smallTalk: 'Just saying hi: no AI needed for that.',
  busy: 'My AI brain is busy or offline right now, so this is my built-in script. Future eras are educated guesses.',
  refused: "I stick to what I can verify about the museum: that's why I held back there.",
  verified: "I checked the AI's answer against my museum facts and gave you the verified version.",
  chat: "I'm an AI companion: I chat freely, and any fact I give is checked against my museum records.",
  gameState: "The machine's status comes from the game itself: I just put it in my own words.",
  open: "That's outside my museum records, so take it as my best guess rather than a verified fact.",
  ai: "I'm an AI, so double-check me on exact dates, and remember the future eras are informed guesses, not certainty.",
};

export interface AskDeps {
  engine: AiEngine;
  log: AiLogger;
}

/** Everything the model was shown: a specific it states must come from here. */
function knownText(input: GenerateInput): string {
  const mission = missionState(input.era);
  return [
    ...INNOVATIONS[input.era].map((i) => `${i.title} ${i.year} ${i.field} ${i.impact}`),
    ...input.docs.map((d) => d.text),
    mission.status,
    mission.nextStep,
    input.context ?? '',
    input.question,
    ...(input.history ?? []).map((t) => t.text),
    '2006 2016 2026 2036 2046',
  ].join(' ');
}

/**
 * The companion's pipeline (défi A): safety guard, retrieve, generate, output guard,
 * verify. The model talks freely; an answer that invents a specific is replaced by
 * the verified one. With the AI off or failing, the scripted brain answers.
 */
export async function ask(req: AskRequest, { engine, log }: AskDeps): Promise<AskResponse> {
  const id = crypto.randomUUID();
  const intent = req.intent ?? 'explain';
  const where = { era: req.era, intent };
  const reply = (answer: string, source: AnswerSource, calls: number, uncertainty: string): AskResponse => ({
    id,
    answer,
    usedAI: source === 'ai',
    source,
    calls,
    uncertainty,
  });

  const unsafe = guardUnsafe(req.question);
  if (!unsafe.allow) {
    log.info(AI_COMPONENT, 'question refused', { ...where, reason: unsafe.reason });
    return reply(unsafe.reply, 'refused', 0, NOTE.refused);
  }

  const docs = retrieve(req.question, req.era);
  const input: GenerateInput = { question: req.question, era: req.era, intent, docs, context: req.context, history: (req.history ?? []).slice(-6) };

  // The scripted floor: small talk, topic filter, refuse without a fact.
  const scripted = async (calls: number, note?: string): Promise<AskResponse> => {
    const chat = smallTalk(req.question, req.era);
    if (chat) return reply(chat, 'fallback', calls, note ?? NOTE.smallTalk);
    const verdict = [guardInput(req.question, intent), guardGrounding(intent, docs, req.era)].find((v) => !v.allow);
    if (verdict && !verdict.allow) {
      log.info(AI_COMPONENT, 'question refused', { ...where, reason: verdict.reason });
      return reply(verdict.reply, 'refused', calls, NOTE.refused);
    }
    const res = await scriptedEngine.generate(input);
    return reply(res.text.trim(), 'fallback', calls, note ?? FALLBACK_UNCERTAINTY);
  };
  if (engine.id === scriptedEngine.id) return scripted(0);

  let raw: string;
  try {
    raw = (await engine.generate(input)).text;
  } catch (err) {
    log.warn(AI_COMPONENT, 'model call failed, scripted fallback', { ...where, engine: engine.id, error: String(err) });
    return scripted(1, NOTE.busy);
  }

  const answer = guardOutput(raw);
  const onMuseumTopic = intent === 'explain' && docs.length > 0;
  const verdict = verifyAnswer(answer, { intent, known: knownText(input), onMuseumTopic, component: COMPONENT[req.era] });
  if (!verdict.ok) {
    log.warn(AI_COMPONENT, 'model answer rejected', { ...where, engine: engine.id, reason: verdict.reason, answer });
    const safe =
      intent === 'explain' && docs.length === 0
        ? `Hmm, je ne connais pas les détails de celle-là : elle n'est pas dans mes fiches. Tu veux savoir ce qui est né en ${req.era} ?`
        : (await scriptedEngine.generate(input)).text.trim();
    return reply(safe, 'fallback', 1, NOTE.verified);
  }

  let note = NOTE.ai;
  if (intent !== 'explain') note = NOTE.gameState;
  else if (!hasSpecifics(answer)) note = NOTE.chat;
  else if (docs.length === 0) note = NOTE.open;
  log.info(AI_COMPONENT, 'model answered', { ...where, engine: engine.id });
  return reply(answer, 'ai', 1, note);
}
