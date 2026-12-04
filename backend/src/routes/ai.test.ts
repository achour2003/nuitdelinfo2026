import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildServer } from "../server";

// Route-level tests. No key in env -> every /ai/ask degrades to fallback.
describe("AI routes", () => {
  const app = buildServer();
  const savedKey = process.env.ANTHROPIC_API_KEY;

  beforeAll(async () => {
    await app.ready();
  });
  beforeEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
  });
  afterAll(async () => {
    if (savedKey) process.env.ANTHROPIC_API_KEY = savedKey;
    await app.close();
  });

  it("POST /ai/ask returns a fallback answer", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/ai/ask",
      payload: { question: "What happened in 2006?", era: "2006" },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.source).toBe("fallback");
    expect(body.answer.length).toBeGreaterThan(0);
  });

  it("POST /ai/ask rejects a bad era with 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/ai/ask",
      payload: { question: "hi", era: "1999" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("POST /ai/ask rejects a missing question with 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/ai/ask",
      payload: { era: "2006" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("GET /ai/meta exposes transparency data", async () => {
    const res = await app.inject({ method: "GET", url: "/ai/meta" });
    expect(res.statusCode).toBe(200);
    expect(typeof res.json().model).toBe("string");
  });

  it("POST /ai/feedback stores a rating (201) and rejects bad input (400)", async () => {
    const ok = await app.inject({
      method: "POST",
      url: "/ai/feedback",
      payload: { interactionId: "abc", rating: "up" },
    });
    expect(ok.statusCode).toBe(201);
    const bad = await app.inject({
      method: "POST",
      url: "/ai/feedback",
      payload: { interactionId: "abc", rating: "nope" },
    });
    expect(bad.statusCode).toBe(400);
  });

  it("POST /ai/ask returns an interaction id for feedback", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/ai/ask",
      payload: { question: "what was big in 2006?", era: "2006" },
    });
    expect(typeof res.json().id).toBe("string");
  });

  it("GET /ui/companion serves the test chat; unknown page is 404", async () => {
    const ok = await app.inject({ method: "GET", url: "/ui/companion" });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toContain("Companion");
    const missing = await app.inject({ method: "GET", url: "/ui/nope" });
    expect(missing.statusCode).toBe(404);
  });

  it("GET /ai/jury lists 3 queries + 1 trap", async () => {
    const res = await app.inject({ method: "GET", url: "/ai/jury" });
    expect(res.statusCode).toBe(200);
    const list = res.json();
    expect(list).toHaveLength(4);
    expect(list.filter((q: { trap?: boolean }) => q.trap)).toHaveLength(1);
  });
});
