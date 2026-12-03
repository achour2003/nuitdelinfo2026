# Copilote Responsable (défi A) — local-first AI companion

**No external LLM/cloud provider.** Everything runs on-device or self-hosted.

## Architecture
```
player question
      │
      ▼
  INPUT guard   (unsafe? off-topic? → graceful refusal)
      │
  RAG retrieve  (local TF-IDF over the inventions knowledge DB)
      │
 GROUNDING guard (no reliable fact → refuse, never hallucinate)
      │
   ENGINE.generate   ← pluggable, LOCAL only:
      │                 • scripted  (always-available floor, no model)
      │                 • webllm    (production backbone, in-browser)
  OUTPUT guard   (concise, clean)
      │
   trace → JSONL (default) or self-hosted Langfuse
```
Files: `src/rag/`, `src/guardrails/`, `src/engine/`, `src/obs/`, pipeline in `src/ai/ask.ts`.

## Response generation
- **Backbone:** WebLLM in the browser (Qwen2.5-1.5B or Llama-3.2-3B) — see `demo/chatbot.html`.
- **Backup:** scripted engine (`src/engine/scripted.ts`) — deterministic, zero deps, always works.
- The browser runs the **same** retrieve+guard logic (mirrored in the demo) for parity.

## Run it
```bash
npm install
npm test                 # 13 unit tests
npx tsx eval/run-eval.ts  # real runs → eval/dashboard.html + eval/results.json (12 cases incl. edge)
npm run dev              # backend on :3001  (GET /ai/meta, /ai/jury ; POST /ai/ask)
```
Open `demo/chatbot.html` in a WebGPU browser → chat, switch models, run the **bake-off**
(both models × edge cases) which exports `webllm-runs.json` in the dashboard schema.

## Observability (Langfuse, self-hosted)
```bash
docker compose -f docker-compose.langfuse.yml up -d   # http://localhost:3030
```
Default is a local JSONL tracer (`eval/traces.jsonl`); flip to Langfuse via `useLangfuse()` in `src/obs/trace.ts`.

## Why Langfuse over LangSmith
LangSmith is closed-source + cloud (reintroduces an external dependency). Langfuse is
open-source and self-hostable — the only choice consistent with "no external provider".

## Model choice (data-driven)
Locked after the bake-off in `demo/chatbot.html`: compare Qwen-1.5B vs Llama-3.2-3B on
the same edge cases, pick on latency + answer quality for the target laptops.
