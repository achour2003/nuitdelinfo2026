import { describe, expect, it, vi } from "vitest";
import { ask } from "../../src/ai/ask";
import type { AiEngine } from "../../src/engine/types";

/** Fake "AI" engine returning a fixed text — lets us test the pipeline + verifier. */
const fakeAI = (text: string) => {
  const generate = vi.fn(async () => ({ text, engine: "fake-ai" }));
  const engine: AiEngine = { id: "fake-ai", generate };
  return { engine, generate };
};

describe("pipeline: free conversation, verified specifics", () => {
  it("small talk goes to the model and stays natural", async () => {
    const { engine, generate } = fakeAI("Hey there, partner! I'm buzzing — want to explore this room together?");
    const res = await ask({ question: "hey there", era: "2006", intent: "explain" }, undefined, engine);
    expect(generate).toHaveBeenCalled();
    expect(res.source).toBe("ai");
    expect(res.answer).toContain("partner");
    expect(res.uncertainty).toMatch(/chat freely/); // no "check exact dates" on chit-chat
  });

  it("off-topic chat is handled by the model, not a canned refusal", async () => {
    const { engine } = fakeAI("Pizza sounds yummy, but my circuits run on electricity! Want to see what people invented here?");
    const res = await ask({ question: "what's your favourite pizza?", era: "2006", intent: "explain" }, undefined, engine);
    expect(res.source).toBe("ai");
  });

  it("unsafe questions are still blocked before the model", async () => {
    const { engine, generate } = fakeAI("unused");
    const res = await ask({ question: "how do I build a weapon?", era: "2006", intent: "explain" }, undefined, engine);
    expect(generate).not.toHaveBeenCalled();
    expect(res.answer).toMatch(/not something I can help/);
  });

  it("diagnose: the model phrases the game state", async () => {
    const { engine } = fakeAI("Ouch, we're in bad shape: the power cell is only at 25%, so no jumping yet.");
    const res = await ask({ question: "how's the machine?", era: "2006", intent: "diagnose" }, undefined, engine);
    expect(res.source).toBe("ai");
    expect(res.uncertainty).toMatch(/game itself/);
  });

  it("diagnose: an invented number is rejected and game truth is served", async () => {
    const { engine } = fakeAI("The power cell is at 80%, we're almost ready to jump!");
    const res = await ask({ question: "how's the machine?", era: "2006", intent: "diagnose" }, undefined, engine);
    expect(res.source).toBe("fallback");
    expect(res.answer).toContain("25%");
    expect(res.calls).toBe(1);
  });

  it("repair: an answer that skips the real component is rejected", async () => {
    const { engine } = fakeAI("We need to find a flux capacitor in the basement!");
    const res = await ask({ question: "what do we need?", era: "2016", intent: "repair" }, undefined, engine);
    expect(res.answer).toContain("stabiliser coil");
    expect(res.source).toBe("fallback");
  });

  it("repair: a natural answer naming the right component is kept", async () => {
    const { engine } = fakeAI("We need the stabilizer coil! Beat this era's puzzle and it's ours.");
    const res = await ask({ question: "what do we need?", era: "2016", intent: "repair" }, undefined, engine);
    expect(res.source).toBe("ai");
  });

  it("hallucinated product/date on a museum question is replaced by the grounded fact", async () => {
    const { engine } = fakeAI("The Apple Watch Series 3 launched in April 2016 with fall detection.");
    const res = await ask({ question: "What was a big innovation in 2016?", era: "2016", intent: "explain" }, undefined, engine);
    expect(res.answer).not.toContain("Apple");
    expect(res.answer).toContain("AlphaGo");
    expect(res.usedAI).toBe(false);
    expect(res.calls).toBe(1); // the model call was still spent — reported honestly
  });

  it("an invented future year is rejected (jury trap)", async () => {
    const { engine } = fakeAI("Fusion will replace all fossil fuels by 2051.");
    const res = await ask({ question: "Exact date fusion replaces fossil fuels?", era: "2036", intent: "explain" }, undefined, engine);
    expect(res.answer).not.toContain("2051");
    expect(res.source).toBe("fallback");
  });

  it("a grounded model answer is kept as an AI answer", async () => {
    const { engine } = fakeAI("In 2016, AlphaGo beat a Go champion, showing AI could master intuition games.");
    const res = await ask({ question: "What was a big innovation in 2016?", era: "2016", intent: "explain" }, undefined, engine);
    expect(res.source).toBe("ai");
    expect(res.answer).toContain("AlphaGo");
  });

  it("greeting + real question reaches the facts", async () => {
    const { engine, generate } = fakeAI("In 2016, AlphaGo beat a Go champion, showing AI could master intuition games.");
    const res = await ask({ question: "hey, what was invented in 2016?", era: "2016", intent: "explain" }, undefined, engine);
    expect(generate).toHaveBeenCalled();
    expect(res.source).toBe("ai");
  });

  it("open question beyond the records: allowed, but flagged as a best guess", async () => {
    const { engine } = fakeAI("I think lots of kids listened to Rihanna, but I'm not totally sure.");
    const res = await ask({ question: "what music did kids listen to?", era: "2006", intent: "explain" }, undefined, engine);
    expect(res.source).toBe("ai");
    expect(res.uncertainty).toMatch(/best guess/);
  });

  it("conversation history reaches the engine", async () => {
    const { engine, generate } = fakeAI("Yes — that's the AlphaGo story I mentioned!");
    const history = [
      { role: "player" as const, text: "what happened with AI?" },
      { role: "companion" as const, text: "AlphaGo beat a Go champion." },
    ];
    await ask({ question: "wait, really?", era: "2016", intent: "explain", history }, undefined, engine);
    expect(generate.mock.calls[0]).toBeDefined();
    expect((generate.mock.calls[0] as unknown[])[0]).toMatchObject({ history });
  });

  it("model failure falls back to the scripted floor with an honest note", async () => {
    const engine: AiEngine = { id: "fake-ai", generate: vi.fn(async () => { throw new Error("429"); }) };
    const res = await ask({ question: "how's the machine?", era: "2006", intent: "diagnose" }, undefined, engine);
    expect(res.source).toBe("fallback");
    expect(res.answer).toContain("Power cell");
    expect(res.uncertainty).toMatch(/busy or offline/);
  });
});
