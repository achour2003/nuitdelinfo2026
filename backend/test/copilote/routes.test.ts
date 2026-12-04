import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app";

// Route-level tests on the real backend app. No FOUNDRY_* / OLLAMA_URL in the
// test env -> the scripted floor answers (degraded mode, hard rule #2).
let app: FastifyInstance;
beforeAll(async () => {
  ({ app } = await buildApp({ config: { corsOrigins: ["http://localhost:5173"] } }));
});
afterAll(() => app.close());

describe("copilote routes", () => {
  it("POST /ai/ask answers with an interaction id (degraded mode)", async () => {
    const res = await app.inject({ method: "POST", url: "/ai/ask", payload: { question: "What happened in 2006?", era: "2006" } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.source).toBe("fallback");
    expect(body.answer.length).toBeGreaterThan(0);
    expect(typeof body.id).toBe("string");
  });

  it("POST /ai/ask validates era, question and history (400)", async () => {
    const bad = [
      { question: "hi", era: "1999" },
      { era: "2006" },
      { question: "hi", era: "2006", intent: "dance" },
      { question: "hi", era: "2006", history: [{ role: "admin", text: "x" }] },
    ];
    for (const payload of bad) {
      const res = await app.inject({ method: "POST", url: "/ai/ask", payload });
      expect(res.statusCode).toBe(400);
    }
  });

  it("POST /ai/ask accepts a valid chat history", async () => {
    const history = [{ role: "player", text: "hi" }, { role: "companion", text: "hello!" }];
    const res = await app.inject({ method: "POST", url: "/ai/ask", payload: { question: "and the machine?", era: "2006", intent: "diagnose", history } });
    expect(res.statusCode).toBe(200);
  });

  it("GET /ai/meta exposes transparency data", async () => {
    const res = await app.inject({ method: "GET", url: "/ai/meta" });
    expect(res.statusCode).toBe(200);
    expect(typeof res.json().model).toBe("string");
  });

  it("GET /ai/jury lists 3 queries + 1 trap", async () => {
    const list = (await app.inject({ method: "GET", url: "/ai/jury" })).json();
    expect(list).toHaveLength(4);
    expect(list.filter((q: { trap?: boolean }) => q.trap)).toHaveLength(1);
  });

  it("POST /ai/feedback stores a rating (201) and rejects bad input (400)", async () => {
    const ok = await app.inject({ method: "POST", url: "/ai/feedback", payload: { interactionId: "abc", rating: "up" } });
    expect(ok.statusCode).toBe(201);
    const bad = await app.inject({ method: "POST", url: "/ai/feedback", payload: { interactionId: "abc", rating: "nope" } });
    expect(bad.statusCode).toBe(400);
  });

  it("GET /ai/stats reports live quality metrics", async () => {
    const res = await app.inject({ method: "GET", url: "/ai/stats" });
    expect(res.statusCode).toBe(200);
    expect(typeof res.json()).toBe("object");
  });

  it("GET /ui/companion serves the test chat; unknown page is 404", async () => {
    const ok = await app.inject({ method: "GET", url: "/ui/companion" });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toContain("Companion");
    expect((await app.inject({ method: "GET", url: "/ui/nope" })).statusCode).toBe(404);
  });
});
