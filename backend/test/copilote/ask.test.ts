import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ask, copilotMeta } from "../../src/ai/ask";
import { JURY_QUERIES } from "../../src/ai/juryQueries";

// With no ANTHROPIC_API_KEY in the test env, aiAvailable() is false and every
// call must degrade to the scripted fallback — this proves hard rule #2.
describe("ask orchestrator (degraded mode, no key)", () => {
  const savedKey = process.env.ANTHROPIC_API_KEY;
  beforeEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
  });
  afterEach(() => {
    if (savedKey) process.env.ANTHROPIC_API_KEY = savedKey;
  });

  it("falls back with usedAI=false and calls=0", async () => {
    const res = await ask({ question: "What happened in 2006?", era: "2006" });
    expect(res.usedAI).toBe(false);
    expect(res.source).toBe("fallback");
    expect(res.calls).toBe(0);
    expect(res.answer.length).toBeGreaterThan(0);
    expect(res.uncertainty).toContain("offline");
  });

  it("logs that it degraded", async () => {
    const log = vi.fn();
    await ask({ question: "status?", era: "2006", intent: "diagnose" }, log);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ component: "ai", level: "info" }),
    );
  });

  it("handles the jury trap gracefully (no invented date)", async () => {
    const trap = JURY_QUERIES.find((q) => q.trap)!;
    const res = await ask(trap.request);
    // Fallback for a future era must flag it as a projection, not a hard date.
    expect(res.answer.toLowerCase()).toContain("projection");
    expect(res.uncertainty.length).toBeGreaterThan(0);
  });
});

describe("copilotMeta (transparency page)", () => {
  it("exposes model, calls-per-action and known limits", () => {
    const meta = copilotMeta(); // no engine env in tests -> scripted floor
    expect(meta.model.toLowerCase()).toContain("local");
    expect(meta.aiEnabled).toBe(false);
    expect(meta.callsPerAction).toBe(0);
    expect(meta.knownLimits.length).toBeGreaterThan(0);
    expect(meta.dataSent.toLowerCase()).toContain("key");
  });
});
