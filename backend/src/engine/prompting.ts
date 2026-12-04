import { missionState } from "../ai/fallbacks";
import { buildCompanionPrompt } from "../ai/prompt";
import type { GenerateInput } from "./types";

/** Shared prompt for the live engines (Foundry, Ollama). */
export function companionPrompt(input: GenerateInput): string {
  return buildCompanionPrompt({
    era: input.era,
    intent: input.intent,
    docs: input.docs,
    mission: missionState(input.era),
    context: input.context,
    history: input.history,
  });
}

/** Generation settings: lively but not wild. */
export const GEN = { temperature: 0.6, maxTokens: 160 };
