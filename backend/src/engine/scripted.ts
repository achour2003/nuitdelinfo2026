import { fallbackAnswer } from "../ai/fallbacks";
import type { AiEngine, GenerateInput, GenerateResult } from "./types";

/**
 * Scripted engine — the always-available floor (no model, no GPU, no download).
 * For "explain" it speaks the retrieved doc so answers stay grounded in the DB.
 */
export const scriptedEngine: AiEngine = {
  id: "scripted",
  async generate(input: GenerateInput): Promise<GenerateResult> {
    if (input.intent === "explain" && input.docs.length > 0) {
      const top = input.docs[0];
      const caveat = top.projected
        ? " (This one is a projection — an educated guess about the future, not a certainty.)"
        : "";
      return {
        engine: "scripted",
        text: `In ${input.era}: ${top.text}${caveat}`,
      };
    }
    return {
      engine: "scripted",
      text: fallbackAnswer(input.intent, input.era, input.question),
    };
  },
};
