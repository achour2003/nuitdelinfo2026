import { describe, expect, it } from "vitest";
import { validateFeedback } from "../../src/mlops/feedback";

describe("validateFeedback", () => {
  it("accepts a valid up/down rating", () => {
    expect(validateFeedback({ interactionId: "x", rating: "up" })).toBeNull();
    expect(validateFeedback({ interactionId: "x", rating: "down", note: "wrong date" })).toBeNull();
  });

  it("rejects bad input", () => {
    expect(validateFeedback(null)).toBeTruthy();
    expect(validateFeedback({ rating: "up" })).toContain("interactionId");
    expect(validateFeedback({ interactionId: "x", rating: "meh" })).toContain("rating");
    expect(validateFeedback({ interactionId: "x", rating: "up", note: 5 })).toContain("note");
  });
});
