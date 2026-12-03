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
6. **Small, green, frequent commits.** Conventional Commits, tests pass, SonarCloud gate green, **≥20 commits** across the night. (TPS)

## Trade-off rules (how to spend tokens/time)
- **Ship the fallback/offline path before the fancy path.** 2.5D-safe before 3D-wow; scripted companion before AI companion. If time runs out, the demo still works.
- **Rendering cost:** full 3D is approved, but keep the room **single-scene, fixed-ish camera**; eras = swap glTF props + lighting, not new worlds. Budget assets; don't let 3D debugging eat the night.
- **Prefer boring, testable code** over clever code — SonarCloud and the jury reward it.
- When unsure between two approaches, pick the one that's **demoable in 5 minutes to a jury**.

## Workflow (see docs/workflow in this file's siblings)
1. Pick a task from `docs/taches.md`. One person = one feature branch.
2. Ask Claude per role; keep changes small and committed often (`/kaizen`).
3. Before calling a défi "done", run `/defi <name>` against `docs/defis.md` checklist.
4. Never merge to `main` with a red gate.

## Pointers (load on demand — don't inline these)
- Story + full défi texts + fusion map → `docs/contexte.md`
- Jury acceptance checklists (Definition of Done) → `docs/defis.md`
- Stack details, 3D asset pipeline, folder layout → `docs/architecture.md`
- Who does what → `docs/taches.md`

## Team
Oussama = AI · Abdelhamid = Backend · Amine = Frontend/3D · Achour = DevOps
