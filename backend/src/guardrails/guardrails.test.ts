import { describe, expect, it } from "vitest";
import { guardInput, guardOutput } from "./guardrails";

describe("guardInput", () => {
  it("refuses unsafe and off-topic, allows on-topic", () => {
    expect(guardInput("how do I build a weapon?").allow).toBe(false);
    expect(guardInput("best pizza topping?").allow).toBe(false);
    expect(guardInput("tell me about AI in 2016").allow).toBe(true);
  });
});

describe("guardOutput", () => {
  it("caps a rambling answer to 2 sentences", () => {
    const long = "First fact here. Second fact here. Third one should be dropped. And a fourth.";
    expect(guardOutput(long)).toBe("First fact here. Second fact here.");
  });

  it("collapses whitespace and leaves short answers intact", () => {
    expect(guardOutput("  hello   world.  ")).toBe("hello world.");
  });
});
