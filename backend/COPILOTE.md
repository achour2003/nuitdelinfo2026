# Copilote Responsable (défi A) — run & test

Model: **Phi-4-mini-instruct on Microsoft Foundry** (open-weight, key server-side only).
Fallback: deterministic scripted brain (works with AI off / rate-limited / down).

## Run (3 commands, from `backend/`)
```bash
docker compose -f docker-compose.langfuse.yml up -d   # Langfuse on :3030 (~1 min first time)
npm install && cp .env.example .env                   # then put the real FOUNDRY_KEY in .env
npm start                                             # backend + UIs on :3001
```

## Use it
| What | URL |
|---|---|
| **Chat with the companion** (era/intent, 👍/👎) | http://localhost:3001/ui/companion |
| Live MLOps metrics | http://localhost:3001/ui/ops |
| Offline eval results | http://localhost:3001/ui/dashboard |
| **Langfuse** (traces + feedback scores) | http://localhost:3030 — `demo@nuitinfo.local` / `nuitinfo123` |
| Transparency data (défi A page) | http://localhost:3001/ai/meta |

## Test it
```bash
npm test                         # 49 unit/route tests (offline)
npx tsx eval/run-eval.ts         # offline eval -> /ui/dashboard
npx tsx eval/live-smoke.ts       # 10 real calls to Phi (facts, game state, trap, chit-chat, off-topic, unsafe)
```

## Pipeline (`src/ai/ask.ts`) — free to talk, not free to invent
safety guard (unsafe → blocked) → RAG retrieve (`src/rag`) → **generate** with a persona prompt
(mission state + museum facts + last 6 chat turns, all intents) → output guard (≤3 sentences)
→ **verifier** (`verifyAnswer`): rejects invented years / percentages, unknown names on museum
topics, and repair answers that skip the real component → the scripted answer is served instead
→ trace (JSONL + Langfuse). AI down / rate-limited → strict scripted floor (unchanged).

The `uncertainty` line says which case you're in: chit-chat, verified fact, best guess
(outside the records), game state in the AI's words, or scripted floor.

## Known limits / gotchas
- Foundry deployment: **10 requests/min** — over that, answers fall back to scripted (no crash).
- This deployment **ignores the system role**; grounding is sent in the user turn (`engine/foundry.ts`).
- Engine by env: `FOUNDRY_*` > `OLLAMA_URL` (self-host, same open model family) > scripted.
- Rotate the Foundry key after the event (it was shared in chat).

MLOps loop details: see `MLOPS.md`.
