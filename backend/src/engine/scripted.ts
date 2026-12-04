import { fallbackAnswer } from '../ai/fallbacks';
import type { AiEngine, GenerateInput, GenerateResult } from './types';

/**
 * The scripted engine: the always-available floor (no model, no network, no key).
 * For `explain` it speaks the best retrieved fact, so answers stay grounded.
 */
export const scriptedEngine: AiEngine = {
  id: 'scripted',
  async generate(input: GenerateInput): Promise<GenerateResult> {
    const top = input.docs[0];
    if (input.intent === 'explain' && top) {
      const caveat = top.projected
        ? ' (This one is a projection: an educated guess about the future, not a certainty.)'
        : '';
      return { engine: 'scripted', text: `In ${input.era}: ${top.text}${caveat}` };
    }
    return { engine: 'scripted', text: fallbackAnswer(input.intent, input.era, input.question) };
  },
};
