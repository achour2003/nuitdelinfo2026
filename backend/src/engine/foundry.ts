import { companionPrompt, GEN } from "./prompting";
import type { AiEngine, GenerateInput, GenerateResult } from "./types";

/**
 * Microsoft Foundry (Azure AI) engine — OpenAI-compatible chat completions.
 * Serves open-weight Phi-4-mini. Hosted cloud: the key lives server-side only
 * (never the browser, défi A rule #1). Grounded on retrieved docs (anti-hallucination).
 *
 * NOTE: Phi-4-mini is open-weight, so the SAME model can be self-hosted on
 * Ollama later for full sovereignty — swap engines via env, no code change.
 */

const TIMEOUT_MS = 20000;

export function makeFoundryEngine(url: string, key: string, model: string): AiEngine {
  return {
    id: `foundry:${model}`,
    async generate(input: GenerateInput): Promise<GenerateResult> {
      // This deployment IGNORES the system role (verified live), so the persona,
      // mission state, facts and recent chat travel inside the user turn.
      const prompt = `${companionPrompt(input)}\n\nPLAYER: ${input.question}\nYOU:`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "api-key": key },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: GEN.temperature,
          max_tokens: GEN.maxTokens,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`foundry ${res.status}`);
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error("empty foundry response");
      return { text, engine: `foundry:${model}` };
    },
  };
}
