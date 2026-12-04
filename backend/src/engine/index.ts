import { anthropicClient, DEFAULT_ANTHROPIC_MODEL, makeAnthropicEngine } from './anthropic';
import { makeFoundryEngine } from './foundry';
import { makeOllamaEngine } from './ollama';
import { scriptedEngine } from './scripted';
import type { AiEngine } from './types';

/** `AI_ENABLED=false` (or `0`, `off`) cuts every model call: the scripted brain answers. */
export function aiEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return !['false', '0', 'off'].includes((env.AI_ENABLED ?? '').trim().toLowerCase());
}

/**
 * Picks the engine from the environment, once at startup. Every live engine is off
 * by default: without a key, or with AI_ENABLED=false, the scripted engine answers.
 * Priority: ANTHROPIC_API_KEY, then FOUNDRY_URL + FOUNDRY_KEY, then OLLAMA_URL.
 */
export function selectEngine(env: NodeJS.ProcessEnv = process.env): AiEngine {
  if (!aiEnabled(env)) return scriptedEngine;
  if (env.ANTHROPIC_API_KEY) {
    return makeAnthropicEngine(anthropicClient(env.ANTHROPIC_API_KEY), env.ANTHROPIC_MODEL || DEFAULT_ANTHROPIC_MODEL);
  }
  if (env.FOUNDRY_URL && env.FOUNDRY_KEY) {
    return makeFoundryEngine(env.FOUNDRY_URL, env.FOUNDRY_KEY, env.FOUNDRY_MODEL || 'Phi-4-mini-instruct');
  }
  if (env.OLLAMA_URL) return makeOllamaEngine(env.OLLAMA_URL, env.OLLAMA_MODEL || 'qwen2.5:1.5b');
  return scriptedEngine;
}
