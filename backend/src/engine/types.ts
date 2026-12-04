import type { AskIntent, Era } from "../../../shared/ai";
import type { RetrievedDoc } from "../rag/retriever";
import type { ChatTurn } from "../../../shared/ai";

/**
 * Pluggable generation engine. The pipeline (guard -> retrieve -> generate ->
 * verify) never knows which engine answered, so we can swap drivers per
 * deployment via env:
 *   - "scripted" : deterministic authored answers (always-available floor)
 *   - "foundry"  : Phi-4-mini on Microsoft Foundry (current live engine)
 *   - "ollama"   : the same open-weight model self-hosted
 */
export interface GenerateInput {
  question: string;
  era: Era;
  intent: AskIntent;
  docs: RetrievedDoc[];
  context?: string;
  /** Last few chat turns, so the companion can hold a conversation. */
  history?: ChatTurn[];
}

export interface GenerateResult {
  text: string;
  /** engine id for stats/traces */
  engine: string;
}

export interface AiEngine {
  readonly id: string;
  generate(input: GenerateInput): Promise<GenerateResult>;
}
