# CLAUDE.md — The Museum of Time (Nuit de l'Info 2026)

> This file is **auto-loaded into every Claude Code session**. Keep it lean.
> Heavy detail lives in `docs/` and is pulled in **only when needed** (to save tokens).

## What we're building (one sentence)
An interactive 3D **"Museum of Time"**: the player is stranded in 2006 with a damaged
time-prototype and an **AI companion robot**; they travel through 4 eras
(2006→2046), discover real innovations, solve puzzles to earn repair components,
and go home. Message: *"To return to the future, you must first understand how you got there."*

## The 5 défis are ONE product (do not build 5 silos)
| Défi | Where it lives in our app |
|------|---------------------------|
| **Copilote Responsable** | the AI companion's **brain** (server-side, transparent, degradable) |
| **Mascotte d'antan** | the AI companion's **face** (personality, reactions, mute controls) |
| **Casse-site** | a museum **puzzle mini-game** (breakout) that unlocks a component |
| **Un café, 2 sucres** | the **error-logging / observability** backend + `/admin/logs` view |
| **TPS / Toyota** | the **CI/CD quality discipline** wrapping the whole repo |

⚠️ **Copilote + Mascotte = the SAME robot.** One component, two angles. Never build two.

## Stack (locked)
- **Frontend:** React + Vite + TypeScript, **Babylon.js** for the 3D room
- **Backend:** Node + Fastify + TypeScript
- **AI:** Anthropic SDK, **server-side only** (`/backend`), model `claude-opus-4-8` (see docs/architecture.md for model notes)
- **Tests:** Vitest + coverage (**LCOV** → SonarCloud)
- **Repo layout:** `/frontend`, `/backend`, `/shared` (shared TS types)

## Hard rules (these win or lose prizes — never violate)
1. **No API key in the browser.** Every AI call goes through a backend proxy route. (Copilote)
2. **Degraded mode is mandatory.** The whole app, incl. the companion, must work with AI **off** (scripted fallbacks). Build the fallback *first*, wire AI *after*. (Copilote)
3. **Accessibility is not optional.** Keyboard-operable, screen-reader labels, and respect `prefers-reduced-motion`. Applies to the companion, the game, and all UI. (Copilote + Mascotte)
4. **Everything errors into the logger.** Frontend errors POST to the backend; backend/DB/API errors are logged with `{timestamp, component, level, message, context}`. (Café)
5. **Companion mute/frequency setting is persisted** (localStorage) and honored on load. (Mascotte)
6. **Small, green, frequent commits.** Conventional Commits, tests pass, SonarCloud gate green, **≥20 commits** across the night. Every change reaches `main` through a PR. (TPS)

## Trade-off rules (how to spend tokens/time)
- **Ship the fallback/offline path before the fancy path.** 2.5D-safe before 3D-wow; scripted companion before AI companion. If time runs out, the demo still works.
- **Rendering cost:** full 3D is approved, but keep the room **single-scene, fixed-ish camera**; eras = swap glTF props + lighting, not new worlds. Budget assets; don't let 3D debugging eat the night.
- **Prefer boring, testable code** over clever code — SonarCloud and the jury reward it.
- When unsure between two approaches, pick the one that's **demoable in 5 minutes to a jury**.

## Workflow — the production line (enforced by CI, see docs/devops.md)
1. **No issue, no code.** Take your assigned GitHub issue (`gh issue list --assignee @me`).
2. Branch from fresh `main`: `<type>/<issue#>-<slug>` (e.g. `feat/12-ai-fallbacks`).
3. Small green **Conventional Commits** (`/kaizen`) — the CI rejects non-conventional subjects.
4. Open the PR with `/pr`: Conventional title + **`Closes #N`** in the body → the issue closes on merge.
5. **Don't touch `VERSION`**: merging to `main` computes and tags `vX.Y.Z` from the Conventional Commits
   (feat → MINOR, fix/perf → PATCH). Only a deliberate jump (e.g. `1.0.0`) edits it.
6. Merge = **rebase-merge only**, after `ci-ok` + `pr-policy` + Sonar gate green and 1 approval.
7. Before calling a défi "done", run `/defi <letter>` against `docs/defis.md`.

## Notes for every agent (DevOps contract — do not break)
- **Never push to `main`**, never force-push, never commit `.env`/keys (gitleaks blocks the PR).
- Backend: listen on `PORT` (3000), expose `GET /health` and `GET /metrics`, **log JSON to stdout**
  with string `level` + `component` + `msg` (pino). DB path from `DB_PATH`. Details: docs/devops.md §5.
- Frontend: call the backend through the relative prefix **`/api`** (Vite dev proxy strips it).
- Both projects: `npm run build`, a **`test` script running Vitest**, `@vitest/coverage-v8` at the
  **same version as vitest**, and a committed **`package-lock.json`** — the Toyota factory runs
  `npm ci` + `npm test` with coverage in every folder that has a `package.json` (no lockfile = red).
- **No `sonar-project.properties`**: Toyota imposes the Sonar settings (no exclusions allowed).
- `infra/`, `.github/` are owned by Achour (CODEOWNERS) — propose
  changes in a PR, don't edit them as a side effect of a feature.
- `main` red or demo at risk → open an issue labelled **`andon`**: everyone stops and helps.

## Pointers (load on demand — don't inline these)
- Story + full défi texts + fusion map → `docs/contexte.md`
- Jury acceptance checklists (Definition of Done) → `docs/defis.md`
- Stack details, 3D asset pipeline, folder layout → `docs/architecture.md`
- Who does what → `docs/taches.md` (and GitHub issues/milestones)
- DevOps: TPS philosophy, PR policy, deploy contract, infra map → `docs/devops.md`
- Incident / "it crashed yesterday" procedure → `docs/runbook.md`
- Contribution steps (short) → `CONTRIBUTING.md`

## Team (GitHub handles — use them for assignees/reviewers)
Oussama = AI (`Oussama-belhout`) · Abdelhamid = Backend (`AbdelhamidOuazzou`) ·
Amine = Frontend/3D (`AmineKerfaiAK`) · Achour = DevOps (`achour2003`)
