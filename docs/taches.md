# taches.md — Who does what

One person = one area = one feature branch. Commit small and often (`/kaizen`).
Verify against `docs/defis.md` with `/defi <letter>` before saying "done".

Dependency order (what unblocks whom):
`shared types + repo skeleton` → `Achour sets CI early` → everyone builds in parallel →
`Amine integrates companion + minigame into scenes` → `demo hardening together`.

---

## Oussama — AI (défi A: Copilote)  ·  branch `feat/copilote`
**Scope:** the companion's brain + all "responsible AI" requirements.
1. `backend/src/ai/`: Anthropic client (`claude-opus-4-8`), server-side only.
2. `POST /ai/ask`: takes `{ context, question, era }`, returns `{ answer, usedAI, calls }`.
3. **Fallback-first:** write `fallbacks.ts` (scripted answers per era/topic) BEFORE wiring
   the real model; `/ai/ask` falls back on error/timeout/AI-off and logs it.
4. Prompt design: companion explains innovations, flags uncertainty, detects "malfunctions",
   guides repairs. Keep it short → few tokens, few calls.
5. Expose **calls-per-action** count (for the "How our copilot works" page — Amine renders it).
6. Prepare the **3 jury queries + 1 trap**; make the trap fail gracefully (refuse/flag).
**Done when:** every box in `defis.md#A` is green.

## Abdelhamid — Backend (défi D: logging + game state)  ·  branch `feat/backend`
**Scope:** data, logging/observability, game progress APIs.
1. Fastify app + `shared` types (`LogEntry`, `Innovation`, `Progress`) — do this first; others import it.
2. **Logging system (défi D):** structured logger + store (SQLite file), levels, context.
   Routes: `POST /logs`, `GET /logs?since=&component=&level=`.
3. Catch + log at every boundary: handlers, DB, external/AI API errors.
4. Game APIs: `GET/POST /progress`, `POST /score` (for casse-site).
5. Seed the `Innovation` dataset per era (medicine/AI/energy/transport…) — coordinate with Oussama.
**Done when:** `defis.md#D` is green and progress/score/ai routes work.

## Amine — Frontend + 3D (défis B + C + scenes)  ·  branch `feat/frontend`
**Scope:** the museum, the companion's face, the breakout game, all UI/UX + a11y.
1. Vite+React+Babylon skeleton; one scene, era-config swap (`scenes/eraConfig.ts`).
2. **Companion UI (défi B):** original mascot visual + tone; ≥3 situational reactions;
   mute/reduce/frequency controls **persisted**; keyboard + no-sound + reduced-motion.
3. **Casse-site (défi C):** breakout in `minigames/`, bricks = obsolete tech, win → component.
4. The 4 era rooms + transition "time jump" effect; keep a **2.5D fallback** per room.
5. "How our copilot works" page + home-page copilot entry point.
6. Wire companion chat to `/ai/ask`; wire score to `/score`; a11y pass across everything.
**Done when:** `defis.md#B` and `#C` are green and the full era flow plays.

## Achour — DevOps (défi E: TPS)  ·  owns `main` + CI
**Scope:** the software factory. **Set this up in the first hour** so green-gate discipline runs all night.
1. Create the public repo; add the **exact Toyota 3-line call file** (unmodified) + identity fingerprint.
2. Protect `main`: block merge on red SonarCloud gate; create `SONAR_TOKEN` secret.
3. CI workflow: install → `vitest --coverage` (LCOV, both projects) → Sonar scan.
4. `sonar-project.properties` wired to the LCOV reports.
5. Deploy/host the app (so défis C/A are reachable) — pick the fastest host.
6. Watch the leaderboard; keep the team at **≥20 commits**, steady cadence.
**Done when:** `defis.md#E` is green and the app is publicly hosted.

---

## Suggested night timeline (adjust to the real start time)
- **H+0 → H+1:** Achour: repo + CI + branch protection. Abdelhamid: `shared` types + Fastify boot.
  Amine: Vite+Babylon one-room scene. Oussama: `/ai/ask` with fallbacks only (no model yet).
- **H+1 → H+4:** parallel build of each area against the `defis.md` checklists.
- **H+4 → H+6:** Amine integrates companion + minigame into scenes; Oussama wires real model.
- **H+6 → close:** demo hardening — run the **Global demo checklist** in `defis.md`, rehearse jury queries.
- **Always:** commit small, keep the gate green, test the **AI-off demo path** (network insurance).
