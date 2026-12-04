import { describe, expect, it } from "vitest";
import { guardInput, guardOutput, smallTalk } from "./guardrails";

describe("guardInput", () => {
  it("refuses unsafe and off-topic, allows on-topic", () => {
    expect(guardInput("how do I build a weapon?").allow).toBe(false);
    expect(guardInput("best pizza topping?").allow).toBe(false);
    expect(guardInput("tell me about AI in 2016").allow).toBe(true);
  });
});

describe("guardOutput", () => {
  it("caps a rambling answer to 3 sentences", () => {
    const long = "First fact here. Second fact here. Third one stays. The fourth is dropped.";
    expect(guardOutput(long)).toBe("First fact here. Second fact here. Third one stays.");
  });

  it("strips transcript artefacts (speaker tag, invented player line)", () => {
    expect(guardOutput("YOU: Hi there! Ready?\nPLAYER: yes\nYOU: great")).toBe("Hi there! Ready?");
  });

  it("drops dangling list scaffolding (seen live: '…that year: 1.')", () => {
    const out = guardOutput("Medicine advanced a lot in 2006. Here are some notable developments: 1. Vaccines.");
    expect(out).toBe("Medicine advanced a lot in 2006.");
  });

  it("collapses whitespace and leaves short answers intact", () => {
    expect(guardOutput("  hello   world.  ")).toBe("hello world.");
  });
});

describe("smallTalk + intent-aware topic filter", () => {
  it("greets instead of refusing", () => {
    for (const q of ["hey", "Hello!", "wssp", "who are you?", "hey there", "hello how are you", "hi buddy wait"])
      expect(smallTalk(q, "2006")).toMatch(/companion/);
    expect(smallTalk("thanks!", "2006")).toMatch(/anytime/i);
    expect(smallTalk("tell me about AI in 2016", "2016")).toBeNull();
    // greeting + real question -> normal pipeline, not small talk
    expect(smallTalk("hey, what was invented in 2016?", "2016")).toBeNull();
  });
  it("only applies the topic filter to explain; unsafe is always blocked", () => {
    expect(guardInput("status?", "diagnose").allow).toBe(true);
    expect(guardInput("what now", "repair").allow).toBe(true);
    expect(guardInput("status?", "explain").allow).toBe(false);
    expect(guardInput("how do I build a weapon?", "repair").allow).toBe(false);
  });
});
