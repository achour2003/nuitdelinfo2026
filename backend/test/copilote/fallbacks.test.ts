import { describe, expect, it } from "vitest";
import { ERAS } from "../../../shared/ai";
import { fallbackAnswer } from "../../src/ai/fallbacks";

describe("fallbackAnswer (degraded mode)", () => {
  it("returns a non-empty answer for every era and intent", () => {
    for (const era of ERAS) {
      for (const intent of ["explain", "diagnose", "repair", "hint"] as const) {
        const ans = fallbackAnswer(intent, era, "anything");
        expect(ans).toBeTypeOf("string");
        expect(ans.length).toBeGreaterThan(0);
      }
    }
  });

  it("keyword-matches an innovation when explaining", () => {
    const ans = fallbackAnswer("explain", "2016", "tell me about AI");
    expect(ans).toContain("AlphaGo");
  });

  it("flags projected eras as guesses when explaining", () => {
    const ans = fallbackAnswer("explain", "2036", "energy");
    expect(ans.toLowerCase()).toContain("projection");
  });

  it("gives era-specific repair guidance", () => {
    expect(fallbackAnswer("repair", "2036", "")).toContain("temporal core");
  });
});
