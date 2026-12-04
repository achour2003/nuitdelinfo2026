import type { FastifyInstance } from "fastify";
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
}
