# defis.md — Definition of Done (jury checklist)

This is the **rubric we're scored against**. A défi is "done" only when every box is
checkable **live, in the demo**. Use `/defi <letter>` to verify before claiming done.
Keep each box honest — a half-working box scores zero.

---

## A — Copilote Responsable  (owner: Oussama)
- [ ] Copilot answers a **precise, stated need** (explain innovations / diagnose the prototype), surfaced on the home page.
- [ ] It **states its uncertainty/limits** in-UI (e.g. "I might be wrong about dates").
- [ ] **No API key in the browser** — verified in DevTools Network/Sources. All calls hit our backend proxy.
- [ ] **Degraded mode:** toggle AI off → app + companion still usable (scripted answers).
- [ ] **Keyboard operable** end to end; **screen-reader** labels on controls and messages (`aria-live`).
- [ ] **"How our copilot works" page:** model used, data sent, **# of AI calls per use**, known limits.
- [ ] **3 example queries prepared for the jury**, including **1 trap query** (and the copilot handles the trap gracefully — refuses / flags uncertainty).

## B — Mascotte d'antan  (owner: Amine, content with Oussama)
- [ ] Mascot is **original** (own visual + tone), tied to the museum/time-travel theme.
- [ ] Reacts to **≥3 distinct situations** (e.g. entering a new era, an error, a puzzle success).
- [ ] Provides **≥1 concrete help** (hint shortcut / explanation / error prevention / guides a task).
- [ ] **Mute + reduce + frequency** controls; choice **persisted** (localStorage) and applied on reload.
- [ ] **Keyboard usable**, understandable **without sound**, respects **`prefers-reduced-motion`**.
- [ ] Bonus: an optional **insistent mode**.

## C — Casse-site  (owner: Amine, integration with Abdelhamid)
- [ ] A working **breakout** mini-game, **integrated into the subject** (bricks = obsolete tech / data; winning = earn a prototype component).
- [ ] **Original twist** on the genre, clearly tied to the museum.
- [ ] **Hosted** and reachable in the deployed app.
- [ ] Fun + readable on the jury screen in a 5-min demo.
- [ ] Score/result **persists** to backend (ties into game progress).

## D — Un café, deux sucres  (owner: Abdelhamid)
- [ ] Errors recorded at **multiple levels**: frontend runtime, backend handler, DB/query, and external/AI API.
- [ ] Each log has **timestamp, component, level, useful diagnostic message, context**.
- [ ] **Browsable `/admin/logs`**: filter by last N days / component / level; readable at a glance.
- [ ] Demo script: trigger an error live → find it in `/admin/logs` in under a minute.
- [ ] Frontend errors are **shipped to the backend** (not just console).
- [ ] Bonus (infra, Achour): every container's logs — incl. crashes, Caddy, nginx — are searchable in
      Grafana « Café — erreurs des derniers jours » (Loki, 7-day retention); admin procedure in `docs/runbook.md`.

## E — Développez façon TPS  (owner: Achour)
- [ ] **Public GitHub repo**, active from registration to close.
- [ ] Toyota **workflow call file** present, **exact 3 lines, unmodified**, with registration **identity fingerprint**.
- [ ] **`main` protected**: merge blocked on red SonarCloud Quality Gate.
- [ ] **`SONAR_TOKEN`** stored as a repo secret (created by repo owner).
- [ ] **≥20 commits** across the night, steady cadence (Kaizen), Conventional Commits.
- [ ] Tests run in CI and produce a **coverage report (Vitest/LCOV)** consumed by SonarCloud.
- [ ] Quality Gate is **green** at demo time.
- [ ] Every change reached `main` through a PR that closed its issue (visible in the repo history).

> DevOps work beyond the jury rubric (deploy, monitoring, alerting, backups) has its own
> Definition of Done in `docs/devops.md` §8.

---

## Global demo checklist (do this ~1h before presenting)
- [ ] Deployed URL works on a fresh browser / incognito.
- [ ] Full happy path: 2006 → repair → next era → … → 2046 return.
- [ ] AI-off toggle still gives a complete demo (in case the network dies).
- [ ] `/admin/logs` shows real entries.
- [ ] Jury's 3 copilot queries + trap rehearsed.
- [ ] SonarCloud gate green; commit count ≥20.
- [ ] Accessibility quick pass: Tab through the UI, reduced-motion on, one screen-reader spot check.
