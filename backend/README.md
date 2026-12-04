# Backend: Museum of Time + Chronoscope

Node 20 + Fastify + TypeScript. SQLite through `sql.js` (WebAssembly: no native build on Windows).
Owner: Abdelhamid. Défi D (*Un café, deux sucres*) lives here, and so does the game's **anti-cheat referee**.

```bash
cd backend
npm install
cp .env.example .env     # optional
npm run demo:seed        # optional: a realistic week of incidents for the demo
npm run dev              # API on http://localhost:3000, console on http://localhost:3000/admin/
npm test                 # npm run test:coverage writes coverage/lcov.info for SonarCloud
npm run typecheck
npm run build && npm start   # production: dist/index.js (+ dist/admin), as the Docker image runs it
```

## Chronoscope: the incident console (`/admin/`)

The défi's admin arrives at 10:30 with "users said it crashed yesterday". Chronoscope is built for exactly that minute:

| What the admin needs | What Chronoscope gives |
|---|---|
| *When* did it break? | **Time ribbon**: errors and warnings over 1h / 24h / 7d, with **spikes detected automatically** (mean + 2σ). Click a spike to see exactly that slice of time. |
| *What* broke? | **Issues**: identical errors are **grouped by fingerprint** (same component, same error type, same message once ids and numbers are masked, same place in our code). The demo week's ~90 errors and warnings collapse into 10 issues. |
| *Which part* of the app? | **Health board**: one lamp per component (ok / degraded / down), errors in the last hour and day. |
| *Why*? | **Diagnosis placard**: a rule-based playbook (`src/logging/diagnose.ts`) maps known signatures to a probable cause, the next action and **who to ping** (Amine, Oussama, Achour or Abdelhamid). Works offline, no AI. |
| *What did the user do?* | **Breadcrumbs and session replay**: the browser records clicks, navigation and API calls before an error. Replay merges a session's frontend and backend events in one timeline, joined by session and request ids. |
| *Hand it to the devs* | **Hand-off ticket**: one key (`c`) produces a Markdown ticket with cause, owner, breadcrumbs, stack and context. |
| *Is it fixed?* | **Triage**: acknowledge, resolve, add a note. A resolved issue that comes back is flagged **regression** and reopened. Every status change is itself logged (audit trail). |
| *Is someone cheating?* | **Players** (`3`): every run with its trust level (clean, suspicious, blocked) and the rules broken in the window. A player's trace lists their moves, oldest first, with the evidence for each refused or flagged one. |
| *Is it happening right now?* | **Live**: new entries stream in over Server-Sent Events; new errors pop a toast. |

Keyboard-first (`j`/`k`, `Enter`, `a`, `r`, `c`, `t`, `1`/`2`/`3`, `/`, `?`), screen-reader labels on every control (the time ribbon included), `prefers-reduced-motion` respected, works on a phone.
Strict Content-Security-Policy; log text is never parsed as HTML (a test enforces it).

### Jury demo (5 minutes)

1. `npm run demo:seed`, then `npm run dev`, open `http://localhost:3000/admin/`.
2. "Users said it crashed yesterday." Show the brass ▼ spike on the ribbon, **yesterday 15:47**, two minutes after the admin went home. Click it: *21 errors in this slice of time, across 5 issues.*
3. Open **WebGL context lost while rendering era 2016**: 11 sessions, probable cause, *ping Amine*, the 24-hour bar, the breadcrumbs ending in the crash.
4. Press `t`: the session replay shows the click on "Time jump to 2016", the missing `smartphone.glb`, the crash, then the backend AI timeout of the same session.
5. Press `c`: the hand-off ticket, ready to paste.
6. Point at **ChunkLoadError**: resolved three days ago, came back today, so it is flagged *regression*.
7. Press `3` for **Players**: one run is *blocked*. Open it: it went to 2036 with 1 exhibit seen, then sent a Casse-Temps score of 99,990. Every refused move shows its evidence. The bot that played a legal run at 300 ms a step is *suspicious* (`too-fast`), not blocked.
8. Live: in another tab open `http://localhost:3000/debug/error?kind=db` (needs `ENABLE_DEBUG_ROUTES=true`). The toast appears within a second, `backend.db` turns *degraded*, the new issue is already diagnosed. That is the "find it in under a minute" requirement, done in seconds.

## The anti-cheat referee

The browser owns the game (`frontend/src/game/progress.ts`) and syncs its state after every change.
The referee (`src/game/referee.ts`, pure functions) replays each sync and each Casse-Temps score against
the rules of that same reducer, and against what it has already seen of the run. Every move is stored, so
each player has a **trace**, visible in Chronoscope › Players.

| Verdict | Meaning | What happens |
|---|---|---|
| `rejected` | No click sequence in the game can produce it (devtools, edited `localStorage`, forged request). | Refused (`409` on progress, `422` on score). The run keeps its last legal state. The player is *blocked*. |
| `suspicious` | Possible but unlikely. | Accepted and flagged. A human could do it, so read the trace before judging. |

| Rule | Verdict | Catches |
|---|---|---|
| `jump-without-component` | rejected | In an era without the component of the era before (e.g. straight to 2036). |
| `component-ahead` | rejected | A component from an era not reached. |
| `puzzle-without-discoveries` | rejected | A component earned before inspecting 3 exhibits of its era. |
| `future-exhibit`, `unknown-id` | rejected | Exhibits from later eras; ids that do not exist. |
| `impossible-score` | rejected | Scores the Casse-Temps engine cannot produce: not a multiple of 10, or above 3,700. |
| `win-score-too-low` | rejected | A win under 450 points (3 golden bricks + 3 fragments caught). |
| `wrong-game` | rejected | A Casse-Temps score for a quiz era. |
| `too-fast` | suspicious | Faster than the fastest plausible human (time per exhibit, puzzle and jump in `shared/catalog.ts`). |
| `era-skip`, `rollback` | suspicious | Two eras in one sync; progress lost without a restart (old save, two tabs). |
| `win-not-seen`, `wrong-era` | suspicious | Casse-Temps component claimed with no winning score received; a round in another era. |
| `no-history` | suspicious | First contact with an advanced run: its past cannot be checked. |

Each finding is also a `backend.anticheat` log entry, so it is grouped into an issue with a playbook diagnosis.
If many players trip the same rule at once, suspect an id mismatch between `shared/catalog.ts` and `eras.ts`, not a wave of cheaters.

## Logging: where errors come from

Every entry: `{ id, timestamp, level, component, message, context, fingerprint, requestId, sessionId }`.
Secrets (API keys, bearer tokens, passwords, cookies) and emails are **redacted before storage**.

| Level | How it is caught | Component |
|---|---|---|
| Browser runtime errors, promise rejections, failed assets, failed API calls | `frontend/src/lib/logger.ts` → `POST /logs`, or `shared/telemetry.ts` → `POST /logs/batch` | `frontend.<zone>` (any zone) |
| Route handler crashes | Fastify error handler | `backend.http` |
| SQL failures | every statement throws `DbError` with its SQL | `backend.db` |
| AI API failures | `logger.error('backend.ai', …)` in the AI proxy | `backend.ai` |
| Rejected requests, slow requests (> `SLOW_REQUEST_MS`) | hooks | `backend.http` (warn) |
| Crashes outside requests | `unhandledRejection` / `uncaughtException` | `backend.http` |
| Refused or flagged player moves | the referee | `backend.anticheat` (warn) |

Every stored entry is also written to stdout as one JSON line (pino: text `level`, ISO `time`, `component` such as `ai`, `db`, `frontend:scene`, `msg`), which Promtail ships to Loki for the Grafana dashboards.

The logger never throws: if the database is down, the entry goes to the console instead.
A browser stuck in an error loop is throttled per IP (`CLIENT_LOGS_PER_MINUTE`). Logs older than `LOG_RETENTION_DAYS` are pruned.

## For the team

**Amine (frontend):** the backend already accepts what the frontend sends today (`POST /progress`, `POST /score`, `POST /logs` with any `frontend.<zone>`).
Two small additions make the referee exact:

```ts
// lib/api.ts: a stable player id, so two players on the same wifi are never mixed up.
const PLAYER_KEY = 'museum.player.v1';
function playerId(): string {
  let id = localStorage.getItem(PLAYER_KEY);
  if (!id) { id = `pl-${crypto.randomUUID().slice(0, 12)}`; localStorage.setItem(PLAYER_KEY, id); }
  return id;
}
// in postJson(): headers: { 'Content-Type': 'application/json', 'x-player-id': playerId() }
```

and send `durationMs` (launch to win) with the Casse-Temps score. Without the header the referee falls back to the session id, then to a hash of IP and user agent.
A refused sync answers `409` with `{ verdict, findings }`: the existing "could not save" warning is enough; the game keeps working offline.
Game ids live in `shared/catalog.ts`, mirrored from `eras.ts`: if you rename an exhibit or a component, change both.

**Oussama (AI):** `buildApp()` returns `logger`. In the AI proxy, log every failure and every fallback:
`logger.with({ requestId: request.id }).error('backend.ai', 'Anthropic timeout, used fallback', { era, ms })`.
Rules for 429, 401 and timeouts already exist in the playbook. `/ai/ask` itself is not written yet: the frontend falls back to its scripted answers until it is.

**Achour (DevOps):** the backend follows `docs/devops.md` §5: `npm run build` → `dist/index.js` (+ `dist/admin/`), `npm start`, `PORT` 3000, `DB_PATH` `./data/museum.db`, `GET /health`, JSON logs on stdout.
`GET /metrics` exposes `http_request_duration_seconds{method,route,status_code}`, `museum_log_entries_total` and `museum_anticheat_findings_total{rule,verdict}`. It answers 404 to any request carrying `X-Forwarded-For`, so the k3s ingress (`/api(/|$)(.*)`) cannot publish it while Prometheus still scrapes it directly.
The console works behind the `/api` prefix (`https://<domain>/api/admin/`). Coverage (`coverage/lcov.info`) includes `shared/` and the console (`admin/console.js`, tested in jsdom): no Sonar exclusion needed.
On the hosted server set `ADMIN_TOKEN` (the console asks for it once per tab) and leave `ENABLE_DEBUG_ROUTES` off except during the demo.

## Routes

| Method | Path | Admin | What |
|---|---|---|---|
| GET | `/health` | | `{ status, time }` |
| POST | `/logs/batch` | | Browser client: `{ sessionId, entries[] }` (≤ 25). Accepts `text/plain` for `sendBeacon`. |
| POST | `/logs` | | One browser entry; session from `x-session-id`. Only `frontend*` components are accepted. |
| GET | `/logs?days=&since=&until=&component=&level=&q=&requestId=&sessionId=&fingerprint=&limit=` | ✓ | Newest first. |
| GET | `/logs/stats?hours=` | ✓ | Timeline buckets, spikes, component health, unresolved count. |
| GET | `/logs/trace/:sessionId` | ✓ | One session, oldest first. |
| GET | `/logs/stream` | ✓ | Server-Sent Events, one `entry` event per new log. Token via `?token=`. |
| GET | `/issues?status=&component=&hours=` | ✓ | Grouped errors with diagnosis. |
| GET | `/issues/:fingerprint` | ✓ | Issue + latest occurrences + 24h hourly counts. |
| PATCH | `/issues/:fingerprint` | ✓ | `{ status?, note? }` |
| GET | `/issues/:fingerprint/report` | ✓ | Markdown hand-off ticket. |
| GET | `/admin/` (also `/admin/logs`) | | The Chronoscope console. |
| GET | `/components` | | The four repair components. |
| POST | `/progress` (or `/progress/:playerId`) | | The frontend's state snapshot. Judged by the referee: `200 { verdict, findings, player }`, or `409` if refused. Player id from the body, `x-player-id`, or the session. |
| GET | `/progress/:playerId` | | The run as the referee sees it. |
| POST | `/score` | | `{ game, era, score, won, durationMs? }`. Judged: `201`, or `422` if refused. |
| GET | `/score?era=e2006` | | Leaderboard: clean rounds only. |
| GET | `/players?trust=clean\|suspicious\|blocked` | ✓ | Runs, most recent first, with move counts and trust. |
| GET | `/players/:playerId` | ✓ | One run and its full trace of moves. |
| GET | `/anticheat?hours=` | ✓ | Players, flagged, blocked, count per rule, recent flagged moves. |
| GET | `/metrics` | | Prometheus. Not served through a reverse proxy. |
| GET | `/debug/error?kind=handler\|db` | | Only with `ENABLE_DEBUG_ROUTES=true`. |

"Admin ✓" routes need header `x-admin-token` when `ADMIN_TOKEN` is set. Every response carries `x-request-id`.
Types for every body and response are in [`../shared/types.ts`](../shared/types.ts).
