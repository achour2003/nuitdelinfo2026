import type { AskIntent, Era } from "../../../shared/ai";
import type { RetrievedDoc } from "../rag/retriever";

/**
 * Pluggable generation engine. The pipeline (retrieve -> guard -> generate)
 * never knows which engine answered, so we can swap drivers per deployment:
 *   - "scripted"  : deterministic authored answers (always-available floor)
 *   - "webllm"    : local in-browser model (production backbone) — frontend
 *   - (future)    : any other LOCAL runtime behind this same interface
 * No cloud providers. Ever.
 */
export interface GenerateInput {
  question: string;
  era: Era;
  intent: AskIntent;
  docs: RetrievedDoc[];
  context?: string;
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
