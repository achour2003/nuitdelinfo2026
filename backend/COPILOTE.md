# Copilote Responsable (défi A) — run & test

The companion's brain lives in this backend as one plugin (`src/copilote.ts`,
registered in `src/app.ts`). Model: **Phi-4-mini-instruct on Microsoft Foundry**
(key server-side only). Fallback: a deterministic scripted brain, so the companion
works with AI off, rate-limited or down.

## Run (from `backend/`)
```bash
docker compose -f docker-compose.langfuse.yml up -d   # optional: Langfuse on :3030
cp .env.example .env                                  # uncomment FOUNDRY_* (+ LANGFUSE_*)
npm ci && npm run dev                                 # backend on :3000
```
No `FOUNDRY_*` / `OLLAMA_URL` set → scripted floor (degraded mode).

## Use it
| What | URL |
|---|---|
| **Chat with the companion** (era/intent, 👍/👎, keeps the conversation) | http://localhost:3000/ui/companion |
| Live MLOps metrics | http://localhost:3000/ui/ops |
| Offline eval results (after `npx tsx eval/run-eval.ts`) | http://localhost:3000/ui/dashboard |
| Langfuse (traces + feedback scores) | http://localhost:3030 — `demo@nuitinfo.local` / `nuitinfo123` |
| Transparency data ("how our copilot works") | http://localhost:3000/ai/meta |

## API (frontend)
`POST /ai/ask { question, era, intent?, context?, history? }` →
`{ id, answer, usedAI, source, calls, uncertainty }` · `POST /ai/feedback { interactionId, rating }`
· `GET /ai/meta` · `GET /ai/jury` · `GET /ai/stats`. Types: `shared/ai.ts`.
Send the last few turns as `history` so the companion keeps the thread.

## Test it
```bash
npm test                         # unit + route tests (offline, scripted floor)
npx tsx eval/run-eval.ts         # offline eval -> /ui/dashboard
npx tsx eval/live-smoke.ts       # 10 real calls (facts, game state, trap, chit-chat, off-topic, unsafe)
```

## Pipeline (`src/ai/ask.ts`) — free to talk, not free to invent
safety guard (unsafe → blocked) → RAG retrieve (`src/rag`) → **generate** with a persona prompt
(mission state + museum facts + last 6 chat turns) → output guard (≤3 sentences)
→ **verifier** (`verifyAnswer`): rejects invented years / percentages, unknown names on museum
topics, and repair answers that skip the real component → the scripted answer is served instead
→ trace (JSONL + Langfuse). AI down / rate-limited → strict scripted floor.

The `uncertainty` line says which case the player is in: chit-chat, verified fact, best guess
(outside the records), game state in the AI's words, or scripted floor.

## Known limits
- Foundry deployment: **10 requests/min** — over that, answers fall back to scripted (no crash).
- This deployment **ignores the system role**; the prompt travels in the user turn (`engine/foundry.ts`).
- Engine by env: `FOUNDRY_*` > `OLLAMA_URL` (self-host, same open model family) > scripted.

MLOps loop details: see `MLOPS.md`.
