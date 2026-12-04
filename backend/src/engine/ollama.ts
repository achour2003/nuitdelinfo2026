import { buildCompanionPrompt } from '../ai/prompt';
import { GEN } from './foundry';
import type { AiEngine, GenerateInput, GenerateResult } from './types';

/**
 * A self-hosted open-weight model behind Ollama: no third-party provider.
 * Off unless OLLAMA_URL is set.
 */
export function makeOllamaEngine(url: string, model: string): AiEngine {
  const base = url.replace(/\/$/, '');
  const id = `ollama:${model}`;
  return {
    id,
    async generate(input: GenerateInput): Promise<GenerateResult> {
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: 'system', content: buildCompanionPrompt(input) },
            { role: 'user', content: input.question },
          ],
          options: { temperature: GEN.temperature, num_predict: GEN.maxTokens },
        }),
        signal: AbortSignal.timeout(GEN.timeoutMs),
      });
      if (!res.ok) throw new Error(`ollama ${res.status}`);
      const data = (await res.json()) as { message?: { content?: string } };
      const text = data.message?.content?.trim();
      if (!text) throw new Error('empty ollama response');
      return { text, engine: id };
    },
  };
}
