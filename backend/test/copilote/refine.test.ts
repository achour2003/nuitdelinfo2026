import { describe, expect, it } from "vitest";
import { buildDataset } from "../../src/mlops/refine";
import type { Trace } from "../../src/obs/trace";
import type { StoredFeedback } from "../../src/mlops/feedback";

const trace = (id: string, answer: string): Trace => ({
  id, ts: "", era: "2006", intent: "explain", question: "q", engine: "ollama:qwen",
  source: "ai", retrievedTitles: [], topScore: 1, latencyMs: 5, answer,
});

describe("buildDataset", () => {
  it("splits 👍 into train and 👎 into review, joined by interaction id", () => {
    const traces = [trace("a", "good answer"), trace("b", "bad answer")];
    const feedback: StoredFeedback[] = [
      { interactionId: "a", rating: "up", ts: "" },
      { interactionId: "b", rating: "down", ts: "", note: "wrong" },
    ];
    const ds = buildDataset(traces, feedback);
    expect(ds.train).toHaveLength(1);
    expect(ds.train[0].messages[1].content).toBe("good answer");
    expect(ds.train[0].meta.rating).toBe("up");
    expect(ds.review).toHaveLength(1);
    expect(ds.review[0].messages[1].content).toBe("bad answer");
  });

  it("ignores feedback with no matching trace", () => {
    const ds = buildDataset([], [{ interactionId: "missing", rating: "up", ts: "" }]);
    expect(ds.train).toHaveLength(0);
  });
});
