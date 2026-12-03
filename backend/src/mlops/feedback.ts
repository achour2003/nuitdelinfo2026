import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Feedback } from "../../../shared/ai";

/**
 * Data gathering (MLOps): persist player feedback on companion answers.
 * Local JSONL — fully sovereign. Joined with traces (by interactionId) to build
 * refinement datasets and quality metrics. See src/mlops/refine.ts.
 */

const FILE = process.env.FEEDBACK_FILE ?? "data/feedback.jsonl";

export interface StoredFeedback extends Feedback {
  ts: string;
}

export function recordFeedback(fb: Feedback): StoredFeedback {
  const entry: StoredFeedback = { ...fb, ts: new Date().toISOString() };
  mkdirSync(dirname(FILE), { recursive: true });
  appendFileSync(FILE, JSON.stringify(entry) + "\n");
  return entry;
}

/** Validate an incoming feedback body; return error string or null. */
export function validateFeedback(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return "body must be an object";
  const b = body as Record<string, unknown>;
  if (typeof b.interactionId !== "string" || b.interactionId === "") return "interactionId required";
  if (b.rating !== "up" && b.rating !== "down") return "rating must be 'up' or 'down'";
  if (b.note !== undefined && typeof b.note !== "string") return "note must be a string";
  return null;
}
