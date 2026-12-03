import { scriptedEngine } from "./scripted";
import { makeOllamaEngine } from "./ollama";
import type { AiEngine } from "./types";

/**
 * Engine selection by environment (all LOCAL / self-hosted — no cloud provider):
 *   OLLAMA_URL set  -> self-hosted Ollama (production backbone)
 *   otherwise       -> scripted (always-available floor; also the test default)
 *
 * WebLLM is a separate frontend path (optional offline mode), not selected here.
 */
export function selectEngine(): AiEngine {
  const url = process.env.OLLAMA_URL;
  if (url) {
    const model = process.env.OLLAMA_MODEL ?? "qwen2.5:1.5b";
    return makeOllamaEngine(url, model);
  }
  return scriptedEngine;
}

export { scriptedEngine, makeOllamaEngine };
export type { AiEngine };
