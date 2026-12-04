import Fastify from "fastify";
import { registerAiRoutes } from "./routes/ai";
import { useLangfuse } from "./obs/trace";
import { makeLangfuseTracer } from "./obs/langfuse";

/**
 * Minimal Fastify boot. Abdelhamid owns the full backend (logging store,
 * progress/score routes); this starts a standalone server so the copilot
 * is runnable on its own during parallel build. The AI routes are the only
 * thing registered here — merge into his app when they converge.
 */
export function buildServer() {
  const app = Fastify({ logger: true });

  // Simple console logger bridge until Abdelhamid's défi-D logger lands.
  const log = (entry: {
    level: "info" | "warn" | "error";
    component: string;
    message: string;
    context?: unknown;
  }) => {
    app.log[entry.level]({ component: entry.component, context: entry.context }, entry.message);
  };

  // Minimal CORS so the frontend + dashboards (other origins) can call us.
  app.addHook("onSend", async (_req, reply, payload) => {
    reply.header("access-control-allow-origin", "*");
    reply.header("access-control-allow-headers", "content-type");
    reply.header("access-control-allow-methods", "GET,POST,OPTIONS");
    return payload;
  });
  app.options("/*", async (_req, reply) => reply.code(204).send());

  // Observability: stream traces to self-hosted Langfuse when configured.
  const langfuse = makeLangfuseTracer();
  if (langfuse) {
    useLangfuse(langfuse);
    app.log.info("langfuse tracer enabled");
  }

  app.get("/health", async () => ({ ok: true }));
  registerAiRoutes(app, log);

  return app;
}

// Start only when run directly (not when imported by tests).
if (process.argv[1] && process.argv[1].endsWith("server.ts")) {
  const app = buildServer();
  const port = Number(process.env.PORT ?? 3001);
  app
    .listen({ port, host: "0.0.0.0" })
    .then((addr) => app.log.info(`copilot backend on ${addr}`))
    .catch((err) => {
      app.log.error(err);
      process.exit(1);
    });
}
