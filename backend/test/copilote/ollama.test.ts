import { afterEach, describe, expect, it, vi } from "vitest";
import { makeOllamaEngine } from "../../src/engine/ollama";
import type { GenerateInput } from "../../src/engine/types";

const input: GenerateInput = {
  question: "what about AI?",
  era: "2016",
  intent: "explain",
  docs: [{ era: "2016", field: "AI", title: "AlphaGo", text: "AlphaGo beats a Go champion", projected: false, score: 1 }],
};

describe("ollama engine", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts to /api/chat and returns the model text", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ message: { content: "  AlphaGo was a milestone.  " } }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const engine = makeOllamaEngine("http://host:11434/", "qwen2.5:1.5b");
    const res = await engine.generate(input);

    expect(res.text).toBe("AlphaGo was a milestone.");
    expect(res.engine).toBe("ollama:qwen2.5:1.5b");
    const calledUrl = (fetchMock.mock.calls[0] as unknown[])[0];
    expect(calledUrl).toBe("http://host:11434/api/chat"); // trailing slash trimmed
  });

  it("throws on non-ok so the pipeline can fall back", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })));
    const engine = makeOllamaEngine("http://host:11434", "m");
    await expect(engine.generate(input)).rejects.toThrow("503");
  });

  it("throws on empty content", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ message: { content: "" } }) })));
    const engine = makeOllamaEngine("http://host:11434", "m");
    await expect(engine.generate(input)).rejects.toThrow("empty");
  });
});
