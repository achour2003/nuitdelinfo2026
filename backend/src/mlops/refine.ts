import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import type { Trace } from "../obs/trace";
import type { StoredFeedback } from "./feedback";

/**
 * Refinement (MLOps): turn real interactions + player feedback into datasets.
 *   👍 answers -> training/few-shot examples (what "good" looks like)
 *   👎 answers -> a review queue (what to fix: prompt, retrieval, or scripted)
 *
 * Fully local + sovereign. Run: `npx tsx src/mlops/refine.ts`
 */

export interface ChatExample {
  messages: { role: "user" | "assistant"; content: string }[];
  meta: { era: string; intent: string; engine: string; rating: "up" | "down" };
}

export interface Dataset {
  train: ChatExample[]; // 👍 — positive examples
  review: ChatExample[]; // 👎 — needs attention
}

/** Pure: join traces with feedback by interaction id and split by rating. */
export function buildDataset(traces: Trace[], feedback: StoredFeedback[]): Dataset {
  const byId = new Map(traces.map((t) => [t.id, t]));
  const train: ChatExample[] = [];
  const review: ChatExample[] = [];
  for (const fb of feedback) {
    const t = byId.get(fb.interactionId);
    if (!t) continue;
    const ex: ChatExample = {
      messages: [
        { role: "user", content: t.question },
        { role: "assistant", content: t.answer },
      ],
      meta: { era: t.era, intent: t.intent, engine: t.engine, rating: fb.rating },
    };
    (fb.rating === "up" ? train : review).push(ex);
  }
  return { train, review };
}

function readJsonl<T>(file: string): T[] {
  try {
    return readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as T);
  } catch {
    return [];
  }
}

function main() {
  const traces = readJsonl<Trace>(process.env.TRACE_FILE ?? "eval/traces.jsonl");
  const feedback = readJsonl<StoredFeedback>(process.env.FEEDBACK_FILE ?? "data/feedback.jsonl");
  const ds = buildDataset(traces, feedback);
  mkdirSync("data", { recursive: true });
  writeFileSync("data/dataset.jsonl", ds.train.map((e) => JSON.stringify(e)).join("\n") + "\n");
  writeFileSync("data/review.jsonl", ds.review.map((e) => JSON.stringify(e)).join("\n") + "\n");
  console.log(`refinement: ${ds.train.length} positive examples -> data/dataset.jsonl`);
  console.log(`            ${ds.review.length} to review       -> data/review.jsonl`);
}

// Run only when invoked directly.
if (process.argv[1]?.endsWith("refine.ts")) main();
