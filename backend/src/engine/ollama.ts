import { buildGroundedSystem } from "../ai/prompt";
import type { AiEngine, GenerateInput, GenerateResult } from "./types";

/**
 * Self-hosted Ollama engine — the production backbone (défi A).
 * The model runs on OUR server (Hetzner CAX21), reached over HTTP. The browser
 * never downloads weights; it only talks to our backend, which calls this.
 * Sovereign: our VM + open weights, no third-party LLM provider.
 */

const TIMEOUT_MS = 20000; // CPU inference of a small model can be slow.

export function makeOllamaEngine(url: string, model: string): AiEngine {
  const base = url.replace(/\/$/, "");
  return {
    id: `ollama:${model}`,
    async generate(input: GenerateInput): Promise<GenerateResult> {
      const system = buildGroundedSystem(input.era, input.docs);
      const res = await fetch(`${base}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: "system", content: system },
            { role: "user", content: input.question },
          ],
          options: { temperature: 0.3, num_predict: 160 },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`ollama ${res.status}`);
      const data = (await res.json()) as { message?: { content?: string } };
      const text = data.message?.content?.trim();
      if (!text) throw new Error("empty ollama response");
      return { text, engine: `ollama:${model}` };
    },
  };
}
