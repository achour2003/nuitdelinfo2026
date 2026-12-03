import Anthropic from "@anthropic-ai/sdk";
import type { AskIntent, Era } from "../../../shared/ai";
import { buildSystem } from "./prompt";

/**
 * Server-side Anthropic client. HARD RULE #1: the browser never sees the key.
 * Every AI call goes through the backend; the key lives in process.env only.
 */

export const MODEL = "claude-opus-4-8";

/** Per-call timeout: if the model is slow, we fall back rather than hang the UI. */
const AI_TIMEOUT_MS = 8000;

let client: Anthropic | null = null;

/** Lazily build the client. Returns null if no key is configured. */
function getClient(): Anthropic | null {
  if (client) return client;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  client = new Anthropic({ apiKey });
  return client;
}

/** True when AI is both switched on and has a key — else we run degraded. */
export function aiAvailable(): boolean {
  const enabled = process.env.AI_ENABLED !== "false"; // default on
  return enabled && getClient() !== null;
}

/**
 * Ask the live model. Throws on any error (caller falls back + logs).
 * Short + cheap: concise system prompt, low effort, thinking off, small cap.
 */
export async function askModel(
  question: string,
  era: Era,
  intent: AskIntent,
  context?: string,
): Promise<string> {
  const c = getClient();
  if (!c) throw new Error("AI client not configured");

  const res = await c.messages.create(
    {
      model: MODEL,
      max_tokens: 300,
      // Companion replies are short + factual — skip thinking for speed/cost.
      // (When the SDK is bumped, add `output_config: { effort: "low" }` too.)
      thinking: { type: "disabled" },
      system: buildSystem(era, intent, context),
      messages: [{ role: "user", content: question }],
    },
    { timeout: AI_TIMEOUT_MS },
  );

  const text = res.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();

  if (!text) throw new Error("Empty model response");
  return text;
}
