import { describe, expect, it, vi } from "vitest";
import { ask } from "./ask";
import type { AiEngine } from "../engine/types";

/** Fake "AI" engine returning a fixed text — lets us test routing + guards. */
const fakeAI = (text: string) => {
  const generate = vi.fn(async () => ({ text, engine: "fake-ai" }));
  const engine: AiEngine = { id: "fake-ai", generate };
  return { engine, generate };
};

describe("pipeline routing + groundedness (regressions from live Phi tests)", () => {
  it("diagnose never reaches the model — deterministic game brain answers", async () => {
    const { engine, generate } = fakeAI("Time machines are science fiction.");
    const res = await ask({ question: "What's wrong with the time machine?", era: "2006", intent: "diagnose" }, undefined, engine);
    expect(generate).not.toHaveBeenCalled();
    expect(res.answer.toLowerCase()).toContain("power cell");
    expect(res.answer).toContain("can't jump yet"); // authored text not truncated
    expect(res.usedAI).toBe(false);
    // AI is online: don't claim "offline mode" for a deliberate scripted answer
    expect(res.uncertainty).not.toMatch(/offline/i);
    expect(res.uncertainty).toMatch(/game state/i);
  });

  it("greeting + real question still reaches the facts", async () => {
    const { engine, generate } = fakeAI("In 2016, AlphaGo beat a Go champion, showing AI could master intuition games.");
    const res = await ask({ question: "hey, what was invented in 2016?", era: "2016", intent: "explain" }, undefined, engine);
    expect(generate).toHaveBeenCalled();
    expect(res.source).toBe("ai");
  });

  it("greeting is not labelled offline", async () => {
    const { engine } = fakeAI("unused");
    const res = await ask({ question: "hey", era: "2006", intent: "explain" }, undefined, engine);
    expect(res.uncertainty).not.toMatch(/offline/i);
  });

  it("repair never reaches the model", async () => {
    const { engine, generate } = fakeAI("I need more context about the component.");
    const res = await ask({ question: "How do I get the next component?", era: "2016", intent: "repair" }, undefined, engine);
    expect(generate).not.toHaveBeenCalled();
    expect(res.answer).toContain("coil");
  });

  it("a hallucinated answer (off the knowledge DB) is replaced by the grounded one", async () => {
    const { engine } = fakeAI("The Apple Watch Series 3 launched in April 2016 with fall detection.");
    const res = await ask({ question: "What was a big innovation in 2016?", era: "2016", intent: "explain" }, undefined, engine);
    expect(res.answer).not.toContain("Apple");
    expect(res.answer).toContain("AlphaGo");
    expect(res.usedAI).toBe(false);
    expect(res.calls).toBe(1); // the model call was still spent — reported honestly
  });

  it("a grounded model answer is kept as an AI answer", async () => {
    const { engine } = fakeAI("In 2016, AlphaGo beat a Go champion, showing AI could master intuition games.");
    const res = await ask({ question: "What was a big innovation in 2016?", era: "2016", intent: "explain" }, undefined, engine);
    expect(res.source).toBe("ai");
    expect(res.usedAI).toBe(true);
    expect(res.answer).toContain("AlphaGo");
  });
});
