import { afterEach, describe, expect, it, vi } from "vitest";
import { makeFoundryEngine } from "../../src/engine/foundry";
import type { GenerateInput } from "../../src/engine/types";

const input: GenerateInput = {
  question: "what about AI?",
  era: "2016",
  intent: "explain",
  docs: [{ era: "2016", field: "AI", title: "AlphaGo", text: "AlphaGo beats a Go champion", projected: false, score: 1 }],
};

describe("foundry engine", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts OpenAI-style chat completions with api-key header", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: " AlphaGo was huge. " } }] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const engine = makeFoundryEngine("https://x/openai/v1/chat/completions", "k", "Phi-4-mini-instruct");
    const res = await engine.generate(input);

    expect(res.text).toBe("AlphaGo was huge.");
    expect(res.engine).toBe("foundry:Phi-4-mini-instruct");
    const opts = (fetchMock.mock.calls[0] as unknown[])[1] as { headers: Record<string, string> };
    expect(opts.headers["api-key"]).toBe("k");
  });

  it("throws on non-ok and on empty content", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) })));
    await expect(makeFoundryEngine("u", "k", "m").generate(input)).rejects.toThrow("429");

    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ choices: [] }) })));
    await expect(makeFoundryEngine("u", "k", "m").generate(input)).rejects.toThrow("empty");
  });
});
