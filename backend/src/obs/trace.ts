import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

/**
 * Observability. Default: local JSONL tracer (fully offline, sovereign).
 * Langfuse (self-hosted, open-source) is the chosen dashboard — flip it on with
 * LANGFUSE_* env vars pointing at YOUR docker instance (see docker-compose).
 * We never send traces to any external cloud by default.
 */

export interface Trace {
  id: string;
  ts: string;
  era: string;
  intent: string;
  question: string;
  engine: string;
  source: "ai" | "fallback" | "refused";
  guard?: string; // guardrail verdict reason, if any
  retrievedTitles: string[];
  topScore: number;
  latencyMs: number;
  answer: string;
}

const FILE = process.env.TRACE_FILE ?? "eval/traces.jsonl";

export interface ExternalTracer {
  trace: (t: Trace) => void;
  score?: (interactionId: string, rating: "up" | "down") => void;
}

let langfuse: ExternalTracer | null = null;

/** Wire a Langfuse client here when LANGFUSE_* is set (self-hosted). */
export function useLangfuse(client: ExternalTracer): void {
  langfuse = client;
}

/** Forward player feedback as a score on the interaction's trace. */
export function scoreFeedback(interactionId: string, rating: "up" | "down"): void {
  langfuse?.score?.(interactionId, rating);
}

export function trace(entry: Trace): void {
  try {
    mkdirSync(dirname(FILE), { recursive: true });
    appendFileSync(FILE, JSON.stringify(entry) + "\n");
  } catch {
    /* tracing must never break the request */
  }
  langfuse?.trace(entry);
}
