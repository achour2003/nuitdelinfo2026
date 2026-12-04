import type { FastifyInstance } from "fastify";
import { ERAS, type AskRequest } from "../../../shared/ai";
import { ask, copilotMeta, type LogFn } from "../ai/ask";
import { JURY_QUERIES } from "../ai/juryQueries";
import { recordFeedback, validateFeedback } from "../mlops/feedback";
import { computeStats } from "../mlops/stats";
import { scoreFeedback } from "../obs/trace";
import type { Feedback } from "../../../shared/ai";

const VALID_INTENTS = ["explain", "diagnose", "repair", "hint"];

/** Validate the incoming body; return an error string or null. */
function validate(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return "body must be an object";
  const b = body as Record<string, unknown>;
  if (typeof b.question !== "string" || b.question.trim() === "")
    return "question is required";
  if (b.question.length > 500) return "question too long (max 500 chars)";
  if (typeof b.era !== "string" || !ERAS.includes(b.era as never))
    return `era must be one of ${ERAS.join(", ")}`;
  if (b.intent !== undefined && !VALID_INTENTS.includes(b.intent as string))
    return `intent must be one of ${VALID_INTENTS.join(", ")}`;
  if (b.history !== undefined) {
    if (!Array.isArray(b.history) || b.history.length > 20) return "history must be an array (max 20)";
    const bad = b.history.some((t: unknown) => {
      const turn = t as { role?: unknown; text?: unknown } | null;
      return (
        !turn ||
        (turn.role !== "player" && turn.role !== "companion") ||
        typeof turn.text !== "string" ||
        turn.text.length > 500
      );
    });
    if (bad) return "history items must be { role: player|companion, text <= 500 chars }";
  }
  return null;
}

/**
 * Copilot routes (défi A). All AI traffic goes through here — the browser
 * never talks to Anthropic directly (hard rule #1).
 */
export function registerAiRoutes(app: FastifyInstance, log?: LogFn): void {
  // POST /ai/ask -> { answer, usedAI, source, calls, uncertainty }
  app.post("/ai/ask", async (request, reply) => {
    const err = validate(request.body);
    if (err) return reply.code(400).send({ error: err });
    return ask(request.body as AskRequest, log);
  });

  // GET /ai/meta -> data for the "How our copilot works" page.
  app.get("/ai/meta", async () => copilotMeta());

  // GET /ai/jury -> the 3 example queries + 1 trap for the demo.
  app.get("/ai/jury", async () => JURY_QUERIES);

  // POST /ai/feedback -> capture 👍/👎 on an answer (MLOps data gathering).
  app.post("/ai/feedback", async (request, reply) => {
    const err = validateFeedback(request.body);
    if (err) return reply.code(400).send({ error: err });
    const stored = recordFeedback(request.body as Feedback);
    scoreFeedback(stored.interactionId, stored.rating); // -> Langfuse score
    return reply.code(201).send(stored);
  });

  // GET /ai/stats -> live quality metrics for the ops dashboard (observability).
  app.get("/ai/stats", async () => computeStats());
}
