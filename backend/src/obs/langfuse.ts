import { Langfuse } from "langfuse";
import type { ExternalTracer, Trace } from "./trace";

/**
 * Langfuse adapter (self-hosted, open-source observability). Returns a tracer
 * only when LANGFUSE_PUBLIC_KEY + LANGFUSE_SECRET_KEY are set, so the default
 * stays the offline JSONL tracer. Points at YOUR self-hosted instance via
 * LANGFUSE_HOST (docker-compose.langfuse.yml) — never an external cloud.
 */
export function makeLangfuseTracer(): ExternalTracer | null {
  const publicKey = process.env.LANGFUSE_PUBLIC_KEY;
  const secretKey = process.env.LANGFUSE_SECRET_KEY;
  const baseUrl = process.env.LANGFUSE_HOST;
  if (!publicKey || !secretKey) return null;

  const lf = new Langfuse({ publicKey, secretKey, baseUrl });
  return {
    trace(e: Trace) {
      lf.trace({
        id: e.id,
        name: `ask:${e.intent}`,
        input: e.question,
        output: e.answer,
        tags: [e.source, e.engine],
        metadata: {
          era: e.era,
          engine: e.engine,
          source: e.source,
          guard: e.guard ?? null,
          topScore: e.topScore,
          retrieved: e.retrievedTitles,
          latencyMs: e.latencyMs,
        },
      });
      // fire-and-forget; tracing must never block or break a request
      lf.flushAsync().catch(() => {});
    },
    score(interactionId, rating) {
      lf.score({ traceId: interactionId, name: "user-feedback", value: rating === "up" ? 1 : 0 });
      lf.flushAsync().catch(() => {});
    },
  };
}
