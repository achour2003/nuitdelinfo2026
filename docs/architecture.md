# architecture.md

Reference. Load when a task touches structure, the AI proxy, the 3D pipeline, or CI.

## Repo layout (keep flat — one night, SonarCloud single project)
```
/
├── CLAUDE.md
├── docs/            contexte.md · defis.md · architecture.md · taches.md
├── .claude/commands/  kaizen.md · defi.md
├── frontend/        React + Vite + TS + Babylon.js
│   └── src/
│       ├── scenes/      era rooms (2006, 2016, 2026, 2036) + transitions
│       ├── companion/   AI companion UI (mascotte face + chat) — défis A/B
│       ├── minigames/   casse-site breakout — défi C
│       ├── game/        progress state, components, level flow
│       ├── admin/       /admin/logs view — défi D (front)
│       ├── lib/         api client, logger, a11y helpers
│       └── ui/          shared components
├── backend/         Node + Fastify + TS
│   └── src/
│       ├── routes/      /ai (proxy), /logs, /progress, /score
│       ├── ai/          Anthropic client + prompt + fallbacks — défi A
│       ├── logging/     structured logger + store — défi D
│       └── db/          SQLite (file) or in-memory store
├── shared/          TS types shared front/back (LogEntry, Innovation, Progress…)
├── infra/           DevOps (owner: Achour) — see docs/devops.md
│   ├── docker/          backend.Dockerfile · frontend.Dockerfile · nginx.conf
│   ├── docker-compose.yml   app + Caddy + Prometheus/Loki/Grafana/Alertmanager
│   ├── caddy/           HTTPS reverse proxy (/api → backend, / → frontend)
│   ├── observability/   prometheus · alertmanager · loki · promtail · blackbox · grafana
│   ├── terraform/github/    repo settings, labels, milestones, main protection (IaC)
│   ├── ansible/         VPS provisioning (docker, firewall, hardening, backups)
│   └── scripts/         deploy.sh (rollback) · backup.sh · kaizen-stats.sh
└── .github/         workflows (ci, pr-policy, security, infra, cd, + Toyota call file),
                     issue/PR templates, CODEOWNERS, dependabot
```
If npm workspaces cost setup time, just run `frontend` and `backend` as two independent
`npm` projects — don't lose 30 min to monorepo tooling.

## AI proxy (défi A — the security spine)
- Browser **never** sees the Anthropic key. Flow: `frontend → POST /ai/ask → backend → Anthropic`.
- Backend holds `ANTHROPIC_API_KEY` in env (`.env`, gitignored).
- Model: **`claude-opus-4-8`** (latest Opus). Use the Anthropic Node SDK server-side.
  Keep calls few and cheap; **count calls per user action** and expose that on the
  "How our copilot works" page (required by défi A).
- **Fallback-first:** `backend/src/ai/fallbacks.ts` returns scripted answers per era/topic.
  `/ai/ask` tries Anthropic; on error/timeout/AI-off flag → returns the fallback and logs it.
  This single pattern satisfies both "degraded mode" (A) and "continuity of service."

## Logging (défi D)
- `shared` defines `LogEntry = { id, timestamp, level, component, message, context? }`.
- Backend logger writes every caught error + notable event to the store (SQLite table or
  JSON file). Levels: `error | warn | info`.
- Frontend `lib/logger.ts` wraps a global `window.onerror` + `unhandledrejection` and
  POSTs to `/logs`. Also log handled catches at boundaries (scene load, AI call, game save).
- `/admin/logs` (front) reads `GET /logs?since=&component=&level=` and renders a table.

## 3D / asset pipeline (Babylon.js — approved, but risk-managed)
- **One room, one scene.** Each era = swap glTF props + materials + lighting + skybox tint.
  Do **not** build 4 separate worlds; transform the one scene (`scenes/eraConfig.ts`).
- Asset order of preference (cheapest first): Babylon primitives + PBR materials →
  free CC0 glTF props (Poly Pisa / Sketchfab CC0) → AI-generated textures → custom Blender.
  **Blender is only for making glTF assets**, not a renderer; reach for it last.
- Keep camera mostly fixed (ArcRotate with limits) — easier to light, cheaper to debug,
  reads clearly on the jury screen.
- **Fallback rule:** keep a 2.5D CSS/canvas version of each room behind a feature flag.
  If Babylon fights you past ~90 min on a scene, ship 2.5D for that era and move on.

## Accessibility (défis A + B — global)
- Every interactive element reachable by `Tab`, visible focus ring.
- Companion messages in an `aria-live="polite"` region; controls have `aria-label`.
- Respect `prefers-reduced-motion`: gate scene transitions + mascot animations behind it.
- The game must be **completable without sound** (text for every audio cue).

## Game model (shared)
- `Innovation { era, field, title, year, impact, quizOrPuzzle }`
- `Progress { currentEra, componentsEarned[], aiEnabled }` persisted to backend + localStorage.
- 4 eras → each yields ≥1 component → all components = prototype repaired → 2046 ending.

## CI / quality (défi E) — full detail in docs/devops.md
- `.github/workflows/`: the **unmodified Toyota call file** + `ci.yml` (install → lint →
  typecheck → `vitest --coverage` LCOV → build, per project; aggregated `ci-ok` check),
  `pr-policy.yml`, `security.yml`, `infra.yml`, `cd.yml`.
- No `sonar-project.properties`: the Toyota workflow imposes Sonar settings (project key
  `achour2003_nuitdelinfo2026`, sources `.`); our PR-time scan in `ci.yml` mirrors them.
- Branch protection on `main` (Terraform): PR + review + `ci-ok` + `pr-policy` + Sonar gate.

## Deployment & ops contract (what infra/ assumes)
- Production = one VPS, Docker Compose, Caddy in front: `https://$DOMAIN/api/*` → backend:3000
  (prefix stripped), everything else → frontend (nginx serving `dist/`, SPA fallback).
- Backend must: listen on `PORT`, serve `GET /health` + `GET /metrics`, log **JSON lines to stdout**
  (`level` as text, `component`, `msg`), store SQLite at `DB_PATH` (persistent volume).
- Frontend must: call the API via relative `/api/...` only (no hard-coded host).
- Logs of every container land in Loki → Grafana « Café » dashboard (backs up `/admin/logs`).
