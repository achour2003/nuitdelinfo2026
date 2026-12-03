import { readFileSync } from "node:fs";
import type { Trace } from "../obs/trace";
import type { StoredFeedback } from "./feedback";

/**
 * Observability (MLOps): aggregate traces + feedback into live quality metrics.
 * Pure `aggregate()` is unit-tested; `computeStats()` reads the local JSONL logs.
 * This powers GET /ai/stats and the ops dashboard — no external cloud needed.
 */

export interface Stats {
  total: number;
  bySource: Record<string, number>;
  refusalRate: number;
  avgLatencyMs: number;
  byEra: Record<string, number>;
  byIntent: Record<string, number>;
  feedback: { up: number; down: number; satisfaction: number };
  generatedAt: string;
}

export function aggregate(traces: Trace[], feedback: StoredFeedback[]): Stats {
  const bySource: Record<string, number> = {};
  const byEra: Record<string, number> = {};
  const byIntent: Record<string, number> = {};
  let latencySum = 0;
  let refused = 0;

  for (const t of traces) {
    bySource[t.source] = (bySource[t.source] ?? 0) + 1;
    byEra[t.era] = (byEra[t.era] ?? 0) + 1;
    byIntent[t.intent] = (byIntent[t.intent] ?? 0) + 1;
    latencySum += t.latencyMs;
    if (t.source === "refused") refused++;
  }

  const up = feedback.filter((f) => f.rating === "up").length;
  const down = feedback.filter((f) => f.rating === "down").length;
  const total = traces.length;

  return {
    total,
    bySource,
    refusalRate: total ? Math.round((refused / total) * 100) : 0,
    avgLatencyMs: total ? Math.round(latencySum / total) : 0,
    byEra,
    byIntent,
    feedback: { up, down, satisfaction: up + down ? Math.round((up / (up + down)) * 100) : 0 },
    generatedAt: new Date().toISOString(),
  };
}

function readJsonl<T>(file: string): T[] {
  try {
    return readFileSync(file, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as T);
  } catch {
    return [];
  }
}

export function computeStats(): Stats {
  const traces = readJsonl<Trace>(process.env.TRACE_FILE ?? "eval/traces.jsonl");
  const feedback = readJsonl<StoredFeedback>(process.env.FEEDBACK_FILE ?? "data/feedback.jsonl");
  return aggregate(traces, feedback);
}
