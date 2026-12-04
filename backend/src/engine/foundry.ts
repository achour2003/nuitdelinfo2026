import { buildCompanionPrompt } from '../ai/prompt';
import type { AiEngine, GenerateInput, GenerateResult } from './types';

/** Focused and short (2 short sentences fit in 70 tokens; each token costs ~40 ms); give up fast so the museum card answers instead. */
export const GEN = { temperature: 0.3, maxTokens: 70, timeoutMs: 8_000 };

/**
 * Phi-4-mini on Microsoft Foundry (OpenAI-compatible chat completions).
 * The key stays on the server. Off unless FOUNDRY_URL and FOUNDRY_KEY are set.
 */
export function makeFoundryEngine(url: string, key: string, model: string): AiEngine {
  const id = `foundry:${model}`;
  return {
    id,
    async generate(input: GenerateInput): Promise<GenerateResult> {
      // This deployment ignores the system role (checked live): the prompt travels in the user turn.
      const prompt = `${buildCompanionPrompt(input)}\n\nPLAYER: ${input.question}\nYOU:`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'api-key': key },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: GEN.temperature,
          max_tokens: GEN.maxTokens,
        }),
        signal: AbortSignal.timeout(GEN.timeoutMs),
      });
      if (!res.ok) throw new Error(`foundry ${res.status}`);
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error('empty foundry response');
      return { text, engine: id };
    },
  };
}
