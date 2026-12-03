# taches.md — Who does what

One person = one area. **One GitHub issue = one short branch `type/N-slug` = one PR** (`Closes #N`).
Every task below exists as a GitHub issue (labels `defi:*`, `area:*`, milestones M0→M3):
`gh issue list --assignee @me`. Commit small and often (`/kaizen`), open PRs with `/pr`.
Verify against `docs/defis.md` with `/defi <letter>` before saying "done".
Process & rules: `docs/devops.md` · short version: `CONTRIBUTING.md`.

Dependency order (what unblocks whom):
`shared types + repo skeleton` → `Achour sets CI early` → everyone builds in parallel →
`Amine integrates companion + minigame into scenes` → `demo hardening together`.

---

## Oussama — AI (défi A: Copilote)  ·  branches `feat/N-…` (scope `copilote`)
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

## Abdelhamid — Backend (défi D: logging + game state)  ·  branches `feat/N-…` (scope `backend`/`logs`)
**Scope:** data, logging/observability, game progress APIs.
1. Fastify app + `shared` types (`LogEntry`, `Innovation`, `Progress`) — do this first; others import it.
2. **Logging system (défi D):** structured logger + store (SQLite file), levels, context.
   Routes: `POST /logs`, `GET /logs?since=&component=&level=`.
3. Catch + log at every boundary: handlers, DB, external/AI API errors.
4. Game APIs: `GET/POST /progress`, `POST /score` (for casse-site).
5. Seed the `Innovation` dataset per era (medicine/AI/energy/transport…) — coordinate with Oussama.
6. **Ops contract (needed by the deploy — do it in M0):** `GET /health`, `GET /metrics` (prom-client),
   pino JSON logs on stdout with string `level` + `component`, `PORT`/`DB_PATH` env,
   `npm run build` / `npm start` / `npm test -- --coverage`. See `docs/devops.md` §5.
7. **Frontend side of défi D** (was unassigned): `frontend/src/lib/logger.ts` (global `onerror` +
   `unhandledrejection` → `POST /api/logs`) and the `/admin/logs` view — pair with Amine for the UI.
**Done when:** `defis.md#D` is green, progress/score/ai routes work, and the container passes its healthcheck.

## Amine — Frontend + 3D (défis B + C + scenes)  ·  branches `feat/N-…` (scope `frontend`/`3d`)
**Scope:** the museum, the companion's face, the breakout game, all UI/UX + a11y.
1. Vite+React+Babylon skeleton; one scene, era-config swap (`scenes/eraConfig.ts`).
2. **Companion UI (défi B):** original mascot visual + tone; ≥3 situational reactions;
   mute/reduce/frequency controls **persisted**; keyboard + no-sound + reduced-motion.
3. **Casse-site (défi C):** breakout in `minigames/`, bricks = obsolete tech, win → component.
4. The 4 era rooms + transition "time jump" effect; keep a **2.5D fallback** per room.
5. "How our copilot works" page + home-page copilot entry point.
6. Wire companion chat to `/ai/ask`; wire score to `/score`; a11y pass across everything.
7. **Ops contract (M0):** all API calls go through the relative prefix `/api` (Vite dev proxy
   `/api` → `localhost:3000`, prefix stripped); `npm run build` → `dist/`; `npm test -- --coverage` (LCOV).
**Done when:** `defis.md#B` and `#C` are green and the full era flow plays.

## Achour — DevOps (défi E: TPS + exploitation)  ·  owns `main`, CI/CD, VPS, observability
**Scope:** the software factory **and** running the product. Set the factory up in the first hour
so green-gate discipline runs all night. Everything is in `infra/` + `.github/`, documented in `docs/devops.md`.

### Défi E — required by the jury
1. Public repo, default branch renamed **`master` → `main`** (the défi says "push on main").
2. Add the **exact Toyota 3-line call file** (unmodified) + registration **identity fingerprint**.
   ⚠️ Needs the template + fingerprint from the TPS registration page — not in the repo yet.
3. SonarCloud (repo owner only): log in with GitHub, **Import repository**, note the **org key**
   (in the URL), **turn off "Automatic Analysis"** (conflicts with CI analysis), generate a token →
   secret **`SONAR_TOKEN`**, repo variable **`SONAR_ORG`** (enables the PR Quality Gate in `ci.yml`).
   Then **register** at https://github.com/Haingue/nuitdelinfo2026/issues/new?template=inscription.yml
   (team name, repo URL, Sonar org key) → the bot replies with our personal call file.
   No `sonar-project.properties` (Toyota imposes settings; exclusions are forbidden).
4. Protect `main` (Terraform): PR + 1 review + `ci-ok` + `pr-policy` + **Sonar Quality Gate** check,
   linear history, no force-push, admins included.
5. CI: install → lint/typecheck → `vitest --coverage` (LCOV, every project) → build. ✅ `ci.yml`
6. Keep the team at **≥20 commits on `main`**, steady cadence (`infra/scripts/kaizen-stats.sh`), watch the leaderboard.

### DevOps beyond the défi (not asked by the jury, but how we run a real product)
7. **Project management as code:** labels, milestones, repo settings via Terraform; issue/PR templates;
   CODEOWNERS; every task as an issue that auto-closes on merge (`Closes #N`).
8. **PR policy (Poka-yoke):** Conventional title + commits, linked issue, branch naming, size labels
   (XL blocks) — `pr-policy.yml`.
9. **Security:** gitleaks on every push, Trivy (deps/IaC/images), dependency-review, CodeQL, Dependabot.
10. **Containers:** multi-stage non-root Dockerfiles with healthchecks; images on GHCR tagged by SHA.
11. **VPS provisioning (Ansible):** Docker, UFW, fail2ban, unattended upgrades, SSH hardening, swap, `deploy` user.
12. **Continuous deployment:** push on `main` → build → Trivy → deploy → healthcheck → **automatic rollback**.
13. **HTTPS + edge:** Caddy (Let's Encrypt, security headers, `/metrics` never public).
14. **Observability:** Prometheus + node-exporter + cAdvisor + blackbox, Loki + Promtail, Grafana dashboards
    « Café — erreurs » (reinforces défi D) and « Santé de la plateforme ».
15. **Alerting / Andon:** Alertmanager + CI/CD failures → Discord.
16. **Backups:** nightly SQLite `.backup`, 7-day rotation, tested restore.
17. **Runbook** for the admin ("it crashed yesterday") → `docs/runbook.md`.
18. **Demo hardening:** public URL check in incognito, rollback drill, AI-off path, one test alert.

**Done when:** `defis.md#E` is green, the app is publicly hosted over HTTPS on the VPS, and the
DevOps Definition of Done in `docs/devops.md` §8 is checked.

---

## Suggested night timeline (adjust to the real start time)
- **H+0 → H+1:** Achour: repo + CI + branch protection + VPS provisioned. Abdelhamid: `shared` types + Fastify boot
  + `/health`. Everyone: read `CONTRIBUTING.md`, take your M0 issues.
  Amine: Vite+Babylon one-room scene. Oussama: `/ai/ask` with fallbacks only (no model yet).
- **H+1 → H+4:** parallel build of each area against the `defis.md` checklists.
- **H+4 → H+6:** Amine integrates companion + minigame into scenes; Oussama wires real model.
- **H+6 → close:** demo hardening — run the **Global demo checklist** in `defis.md`, rehearse jury queries.
- **Always:** commit small, keep the gate green, test the **AI-off demo path** (network insurance).
- **End of each milestone:** 5-min Kaizen retro → one `kaizen` issue for what slowed us down.
