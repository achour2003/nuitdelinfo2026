import { describe, expect, it } from "vitest";
import { aggregate } from "../../src/mlops/stats";
import type { Trace } from "../../src/obs/trace";
import type { StoredFeedback } from "../../src/mlops/feedback";

const t = (p: Partial<Trace>): Trace => ({
  id: "i", ts: "", era: "2006", intent: "explain", question: "q", engine: "scripted",
  source: "ai", retrievedTitles: [], topScore: 0, latencyMs: 10, answer: "a", ...p,
});

describe("aggregate", () => {
  it("computes source/era/latency/refusal metrics", () => {
    const s = aggregate(
      [t({ source: "ai", latencyMs: 10 }), t({ source: "fallback", latencyMs: 30 }), t({ source: "refused", era: "2016" })],
      [],
    );
    expect(s.total).toBe(3);
    expect(s.bySource).toEqual({ ai: 1, fallback: 1, refused: 1 });
    expect(s.refusalRate).toBe(33);
    expect(s.avgLatencyMs).toBe(Math.round((10 + 30 + 10) / 3));
    expect(s.byEra["2016"]).toBe(1);
  });

  it("computes feedback satisfaction", () => {
    const fb: StoredFeedback[] = [
      { interactionId: "a", rating: "up", ts: "" },
      { interactionId: "b", rating: "up", ts: "" },
      { interactionId: "c", rating: "down", ts: "" },
    ];
    const s = aggregate([t({})], fb);
    expect(s.feedback).toEqual({ up: 2, down: 1, satisfaction: 67 });
  });

  it("handles empty input", () => {
    const s = aggregate([], []);
    expect(s.total).toBe(0);
    expect(s.avgLatencyMs).toBe(0);
    expect(s.feedback.satisfaction).toBe(0);
  });
});
