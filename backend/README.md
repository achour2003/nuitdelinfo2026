# Backend — The Museum of Time

One Node + Fastify + TypeScript service. The browser never calls it directly:
everything goes through `https://<domain>/api/...`, and Caddy strips the `/api` prefix
(`/api/health` → `backend:3000/health`). Shared types live in [`../shared`](../shared).

## Run

```bash
npm ci
npm run dev        # tsx watch, http://localhost:3000
npm test           # Vitest
npm run build      # esbuild bundle → dist/server.js
npm start          # node dist/server.js (what the Docker image runs)
```

Settings come from the environment (see [`.env.example`](.env.example)): `PORT` (3000), `HOST`, `CORS_ORIGIN`,
`NODE_ENV`, `ADMIN_TOKEN`, `METRICS_PORT`, `LOG_LEVEL`, `DB_PATH`, `SLOW_REQUEST_MS`,
`CLIENT_LOGS_PER_MINUTE`, `LOG_RETENTION_DAYS`, `ENABLE_DEBUG_ROUTES`.

## Routes

| Route | What |
|---|---|
| `GET /health` | `{ status: 'ok', time }` for healthchecks and the automatic rollback |
| `GET /metrics` | Prometheus metrics; 404 when the request came through the proxy (`X-Forwarded-For`) |
| `POST /logs` | One browser error `{ level, component: 'frontend[.zone]', message, context?, timestamp? }` → 201 |
| `POST /logs/batch` | `{ sessionId, entries[≤25] }` → 202; also `text/plain` for `navigator.sendBeacon` |
| `GET /admin/` | Chronoscope, the incident console (`/admin/logs` opens it too) |
| `GET /logs` | Admin. Filters: `since`, `until`, `days`, `component`, `level`, `requestId`, `sessionId`, `q`, `limit` |
| `GET /logs/trace/:sessionId` | Admin. Everything one browser tab did, oldest first |
| `GET /logs/stats?hours=` | Admin. Timeline buckets, spikes, component health, open incidents |
| `GET /logs/stream` | Admin. Server-Sent Events, one `entry` event per new log (token via `?token=`) |
| `GET /issues?status=&component=&hours=` | Admin. Incidents (identical errors grouped) with their diagnosis |
| `GET /issues/:fingerprint` | Admin. One incident, its latest occurrences and 24 h hourly counts |
| `PATCH /issues/:fingerprint` | Admin. `{ status?: open\|acknowledged\|resolved, note? }` |
| `GET /issues/:fingerprint/report` | Admin. Markdown hand-off ticket |
| `GET /debug/error?kind=handler\|db\|ai` | Only with `ENABLE_DEBUG_ROUTES=true`: a real error per level for the demo (route, SQL, AI provider timeout answered with the scripted fallback) |
| `GET /components` | The four repair components |
| `POST /progress` (or `/progress/:playerId`) | The frontend's state snapshot, judged by the referee: `200 { verdict, findings, player }`, or `409` if refused |
| `GET /progress/:playerId` | The run as the referee sees it |
| `POST /score` | `{ game, era, score, won, durationMs? }`, judged: `201`, or `422` if refused |
| `GET /score?era=e2006` | Leaderboard: clean rounds only |
| `GET /players?trust=clean\|suspicious\|blocked` | Admin. Runs, most recent first, with move counts and trust |
| `GET /players/:playerId` | Admin. One run and its full trace of moves |
| `GET /anticheat?hours=` | Admin. Players, flagged, blocked, count per rule, recent flagged moves |

## Errors and logs (défi D)

Every backend module logs through one `Logger` (`error`/`warn`/`info`, a `component` such as
`backend.db`, a message and a context). Entries land in SQLite (`logs` table) **and** on stdout as JSON.
Failed requests are logged by the Fastify error handler: validation and 4xx as `warn`, 5xx as `error`
under `backend.http`, or `backend.db` with the SQL when a query failed. The client only ever sees
`{ error, requestId }`. The browser may only report `frontend.*` components, and one IP may send at most
`CLIENT_LOGS_PER_MINUTE` entries.

Before storing, secrets (API keys, tokens, emails, credentials) are redacted. Every warning and error gets a
**fingerprint** (component + message with numbers, ids and URLs stripped), so identical errors become one
**incident** with counts, sessions, a triage status and a rule-based diagnosis naming the likely owner.
A resolved incident that happens again is flagged as a regression. The API path stays `/issues`; the
console calls them incidents, so they are not confused with the project's GitHub issues.


Every response carries an `x-request-id` header. A well-formed `x-request-id` sent by the
browser is reused, so a frontend error and the backend's log of the same call can be joined.

## Chronoscope: the incident console (`/admin/`)

The défi's admin arrives at 10:30 with "users said it crashed yesterday". Chronoscope is built for that minute.

| What the admin needs | What Chronoscope gives |
|---|---|
| *How bad is it?* | **Headline**: open incidents, errors, warnings and spikes over 1h / 24h / 7d. |
| *When* did it break? | **Time ribbon**: errors and warnings over time, with **spikes detected automatically** (mean + 2σ). Click a bar to read exactly that slice of time in the log. |
| *Which part* of the app? | **Health board**: one lamp per component (ok / degraded / down), errors in the last hour and day. Click one to filter everything on it. |
| *What did the user do?* | **Log and session replay**: every entry, filtered by level, text, request or session. Replay merges a browser tab's breadcrumbs (clicks, navigation, API calls) and its backend events in one timeline, joined by session and request ids. |
| *What* broke? | **Incidents**: identical errors grouped by fingerprint. The demo week's ~90 errors and warnings collapse into 10 incidents. |
| *Why*? | **Diagnosis placard**: a rule-based playbook (`src/logging/diagnose.ts`) gives a probable cause, the next action and **who to ping**. Works offline, no AI. |
| *Hand it to the devs* | **Hand-off ticket**: one key (`c`) produces a Markdown ticket with cause, owner, breadcrumbs, stack and context. |
| *Is it fixed?* | **Triage**: acknowledge, resolve, add a note. A resolved incident that comes back is flagged **regression**. Every status change is itself logged. |
| *Is someone cheating?* | **Players**: every run with its trust level (clean, suspicious, blocked) and the rules broken in the window. A player's trace lists their moves with the evidence for each refused or flagged one. |
| *Is it happening right now?* | **Live**: new entries stream in over Server-Sent Events (`l` pauses and counts what you missed). |

Keyboard-first (`j`/`k`, `Enter`, `a`, `r`, `c`, `t`, `1`/`2`/`3`, `/`, `l`, `Esc`, `?`), screen-reader labels on every control (the time ribbon included), `prefers-reduced-motion` respected.

Plain HTML, CSS and ES modules in `admin/`, no build step (`npm run build` copies them to `dist/admin`).
`js/core.js` holds the state, the API client and the DOM helper: the page is only ever built with
`createElement` and text nodes, because log text comes from browsers. `js/shell.js` draws what every view
shares; each view is one module that registers itself, imported by `console.js`. Files are served with a
strict Content-Security-Policy, and only those found in `admin/` at startup. Behind the reverse proxy the
console lives at `/api/admin/` and calls the API under `/api`. When the server has an `ADMIN_TOKEN`, the
console asks for it once and keeps it for the tab.

## The anti-cheat referee

The browser owns the game (`frontend/src/game/progress.ts`) and syncs its state after every change.
The referee (`src/game/referee.ts`, pure functions) replays each sync and each Casse-Temps score against
the rules of that same reducer, and against what it has already seen of the run. Every move is stored, so
each player has a **trace** (`GET /players/:playerId`).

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


Each finding is also a `backend.anticheat` warning in the log and a `museum_anticheat_findings_total{rule,verdict}` count.
If many players trip the same rule at once, suspect an id mismatch between `shared/catalog.ts` and the frontend's eras, not a wave of cheaters.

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

## Ops contract (docs/devops.md §5)

- **Logs**: one JSON line per event on stdout, `level` in text (`"error"`, not `50`), ISO `time`,
  `component` and `msg`, which Promtail turns into Loki labels.
- **Metrics**: `http_request_duration_seconds{method,route,status_code}` plus Node's default metrics.
  Compose's Prometheus scrapes `backend:3000/metrics`. With `METRICS_PORT` set (9464 on k3s), a second
  port serves only `/metrics`, and the ingress never reaches it.
- **Admin data** needs `ADMIN_TOKEN` (header `x-admin-token`, or `?token=` for EventSource).
  With `NODE_ENV=production` and no token, the admin API answers 503 instead of exposing session ids.

Why esbuild and not `tsc`: the code imports without file extensions (`moduleResolution: Bundler`)
and reaches into `../shared`, which plain `tsc` output cannot run in Node. `tsc --noEmit` still type-checks.
