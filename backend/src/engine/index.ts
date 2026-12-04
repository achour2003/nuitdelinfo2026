import { scriptedEngine } from "./scripted";
import { makeOllamaEngine } from "./ollama";
import { makeFoundryEngine } from "./foundry";
import type { AiEngine } from "./types";

/**
 * Engine selection by environment. Priority:
 *   FOUNDRY_URL set -> Microsoft Foundry (Phi-4-mini, hosted open-weight)
 *   OLLAMA_URL set  -> self-hosted Ollama (sovereign, EU)
 *   otherwise       -> scripted (always-available floor; test default)
 *
 * All drivers share the AiEngine interface, so switching is a config change.
 * WebLLM is a separate frontend path (optional offline mode).
 */
export function selectEngine(): AiEngine {
  if (process.env.FOUNDRY_URL && process.env.FOUNDRY_KEY) {
    return makeFoundryEngine(
      process.env.FOUNDRY_URL,
      process.env.FOUNDRY_KEY,
      process.env.FOUNDRY_MODEL ?? "Phi-4-mini-instruct",
    );
  }
  if (process.env.OLLAMA_URL) {
    return makeOllamaEngine(process.env.OLLAMA_URL, process.env.OLLAMA_MODEL ?? "qwen2.5:1.5b");
  }
  return scriptedEngine;
}

export { scriptedEngine, makeOllamaEngine, makeFoundryEngine };
export type { AiEngine };
