import type { AskIntent, ChatTurn, Era } from '../../../shared/ai';

/** A knowledge-base fact found for the question. */
export interface RetrievedDoc {
  era: Era;
  field: string;
  title: string;
  text: string;
  projected: boolean;
  score: number;
}

export interface GenerateInput {
  question: string;
  era: Era;
  intent: AskIntent;
  docs: RetrievedDoc[];
  context?: string;
  /** Last chat turns, so the companion can hold a conversation. */
  history?: ChatTurn[];
}

export interface GenerateResult {
  text: string;
  /** Engine id, for traces and the transparency page. */
  engine: string;
}

/**
 * A generation engine. The pipeline never knows which one answers, so the engine
 * is a configuration choice: `scripted` (always available) or a live model.
 */
export interface AiEngine {
  readonly id: string;
  generate(input: GenerateInput): Promise<GenerateResult>;
}
