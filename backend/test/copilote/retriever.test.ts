import { describe, expect, it } from "vitest";
import { retrieve, tokenize } from "../../src/rag/retriever";
import { scriptedEngine } from "../../src/engine/scripted";

describe("retriever (local TF-IDF knowledge base)", () => {
  it("finds the era fact matching the question", () => {
    expect(retrieve("tell me about the vaccine", "2006")[0]?.title).toMatch(/HPV/);
  });

  it("a generic question returns the era's headline fact", () => {
    expect(retrieve("hey, what was invented in 2016?", "2016")).toHaveLength(1);
  });

  it("refuses a concrete topic the era doesn't know (no fake match on the year)", () => {
    expect(retrieve("teleportation in 2006", "2006")).toEqual([]);
  });

  it("drops filler words", () => {
    expect(tokenize("Hey, what was the big innovation?")).toEqual([]);
  });
});

describe("scripted engine (degraded-mode floor)", () => {
  it("answers deterministically without any model", async () => {
    const docs = retrieve("vaccine", "2006");
    const res = await scriptedEngine.generate({ question: "vaccine?", era: "2006", intent: "explain", docs });
    expect(res.engine).toBe("scripted");
    expect(res.text).toMatch(/HPV/);
  });
});
