# MLOps loop — Copilote (local-first, sovereign)

Everything runs on our own infra; no external cloud/LLM provider.

```
        ┌──────────────────────────────────────────────┐
        │  GATHER     every /ai/ask -> trace (JSONL)     │  src/obs/trace.ts
        │             👍/👎 -> /ai/feedback (JSONL)       │  src/mlops/feedback.ts
        ├──────────────────────────────────────────────┤
        │  OBSERVE    GET /ai/stats + demo/ops.html      │  src/mlops/stats.ts
        │             (optional) self-hosted Langfuse    │  docker-compose.langfuse.yml
        ├──────────────────────────────────────────────┤
        │  REFINE     traces + 👍  -> data/dataset.jsonl  │  src/mlops/refine.ts
        │             traces + 👎  -> data/review.jsonl   │
        ├──────────────────────────────────────────────┤
        │  EVALUATE   12 cases (happy + edge) -> dashboard│  eval/run-eval.ts
        │             regression gate before redeploy    │
        └──────────────────────────────────────────────┘
                 ▲                                   │
                 └──────── redeploy (Hetzner) ───────┘
```

## Commands
```bash
npx tsx eval/run-eval.ts        # quality dashboard (eval/dashboard.html)
npx tsx src/mlops/refine.ts     # build dataset.jsonl + review.jsonl from real runs
# live ops: start backend -> open demo/ops.html (reads /ai/stats)
```

## What each stage gives us
- **Gather:** every interaction + player rating is captured locally (no PII, no cloud).
- **Observe:** refusal rate, latency, era/intent mix, satisfaction — live, at a glance.
- **Refine:** 👍 answers become positive/few-shot examples; 👎 answers become a review
  queue to fix prompt, retrieval, or scripted fallbacks (and later, local fine-tuning).
- **Evaluate:** the edge-case suite is the regression gate — never redeploy on a red run.

## Guardrails feeding the loop
Anti-hallucination is measured, not assumed: refusals are traced, so `refusalRate`
and the edge-case pass rate are visible every run.
