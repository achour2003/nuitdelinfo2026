import type { FastifyInstance } from "fastify";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { LogFn } from "./ai/ask";
import { makeLangfuseTracer } from "./obs/langfuse";
import { useLangfuse } from "./obs/trace";
import { registerAiRoutes } from "./routes/ai";

/** Structured log line `{timestamp, component, level, message, context}` (hard rule #4). */
const stdoutLog: LogFn = (entry) => {
  const line = JSON.stringify({ timestamp: new Date().toISOString(), ...entry });
  if (entry.level === "error") console.error(line);
  else if (entry.level === "warn") console.warn(line);
  else console.log(line);
};

/** Test pages served by the backend (same origin, nothing else to run). */
const PAGES: Record<string, string> = {
  companion: "../demo/companion.html", // chat with the companion
  ops: "../demo/ops.html", // live MLOps metrics
  dashboard: "../eval/dashboard.html", // offline eval results (npx tsx eval/run-eval.ts)
};

/**
 * Copilote (défi A) as one plugin: the backend app registers it once.
 * Everything AI lives behind these routes — the browser never holds a key.
 */
export async function registerCopilote(app: FastifyInstance, log: LogFn = stdoutLog): Promise<void> {
  // Self-hosted Langfuse when LANGFUSE_* is set; otherwise local JSONL traces only.
  const langfuse = makeLangfuseTracer();
  if (langfuse) {
    useLangfuse(langfuse);
    log({ level: "info", component: "ai", message: "langfuse tracer enabled" });
  }
  registerAiRoutes(app, log);

  // The pages are absent from the production image, which simply answers 404.
  app.get("/ui/:page", async (req, reply) => {
    const rel = PAGES[(req.params as { page: string }).page];
    if (!rel) return reply.code(404).send({ error: "unknown page" });
    try {
      const html = await readFile(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
      return reply.type("text/html").send(html);
    } catch {
      return reply.code(404).send({ error: "page not available in this build" });
    }
  });
}
