# Backend: Museum of Time + Chronoscope

Node 20 + Fastify + TypeScript. SQLite through `sql.js` (WebAssembly: no native build on Windows).
Owner: Abdelhamid. Défi D (*Un café, deux sucres*) lives here.

```bash
cd backend
npm install
cp .env.example .env     # optional
npm run demo:seed        # optional: a realistic week of incidents for the demo
npm run dev              # API on http://localhost:3001, console on http://localhost:3001/admin/
npm test                 # npm run test:coverage writes coverage/lcov.info for SonarCloud
npm run typecheck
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
| *Is it happening right now?* | **Live**: new entries stream in over Server-Sent Events; new errors pop a toast. |

Keyboard-first (`j`/`k`, `Enter`, `a`, `r`, `c`, `t`, `/`, `?`), screen-reader labels on every control (the time ribbon included), `prefers-reduced-motion` respected, works on a phone.
Strict Content-Security-Policy; log text is never parsed as HTML (a test enforces it).

### Jury demo (5 minutes)

1. `npm run demo:seed`, then `npm run dev`, open `http://localhost:3001/admin/`.
2. "Users said it crashed yesterday." Show the brass ▼ spike on the ribbon, **yesterday 15:47**, two minutes after the admin went home. Click it: *21 errors in this slice of time, across 5 issues.*
3. Open **WebGL context lost while rendering era 2016**: 11 sessions, probable cause, *ping Amine*, the 24-hour bar, the breadcrumbs ending in the crash.
4. Press `t`: the session replay shows the click on "Time jump to 2016", the missing `smartphone.glb`, the crash, then the backend AI timeout of the same session.
5. Press `c`: the hand-off ticket, ready to paste.
6. Point at **ChunkLoadError**: resolved three days ago, came back today, so it is flagged *regression*.
7. Live: in another tab open `http://localhost:3001/debug/error?kind=db` (needs `ENABLE_DEBUG_ROUTES=true`). The toast appears within a second, `backend.db` turns *degraded*, the new issue is already diagnosed. That is the "find it in under a minute" requirement, done in seconds.

## Logging: where errors come from

Every entry: `{ id, timestamp, level, component, message, context, fingerprint, requestId, sessionId }`.
Secrets (API keys, bearer tokens, passwords, cookies) and emails are **redacted before storage**.

| Level | How it is caught | Component |
|---|---|---|
| Browser runtime errors, promise rejections, failed assets, failed API calls | `shared/telemetry.ts` → `POST /logs/batch` | `frontend*` |
| Route handler crashes | Fastify error handler | `backend.http` |
| SQL failures | every statement throws `DbError` with its SQL | `backend.db` |
| AI API failures | `logger.error('backend.ai', …)` in the AI proxy | `backend.ai` |
| Rejected requests, slow requests (> `SLOW_REQUEST_MS`) | hooks | `backend.http` (warn) |
| Crashes outside requests | `unhandledRejection` / `uncaughtException` | `backend.http` |

The logger never throws: if the database is down, the entry goes to the console instead.
A browser stuck in an error loop is throttled per IP (`CLIENT_LOGS_PER_MINUTE`). Logs older than `LOG_RETENTION_DAYS` are pruned.

## For the team

**Amine (frontend):** use the telemetry client. It needs no setup beyond this:

```ts
import { createTelemetry } from '../../shared/telemetry';
const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';
export const telemetry = createTelemetry({ endpoint: `${API}/logs/batch`, apiBase: API, storage: sessionStorage,
  sendBeacon: (url, body) => navigator.sendBeacon(url, body) });
telemetry.install(window);

telemetry.breadcrumb('game', 'Entered 2016 room');           // key moments
const res = await telemetry.fetch(`${API}/progress/${id}`);   // instead of fetch() for our API
try { loadRoom(era) } catch (e) { telemetry.captureError('frontend.scene', e, { era }) }
```

Vite only serves files inside the frontend folder by default: add `server: { fs: { allow: ['..'] } }` to `vite.config.ts` so `../shared` can be imported.
Add `data-telemetry="Repair the coil"` on important buttons for readable breadcrumbs.

**Oussama (AI):** `buildApp()` returns `logger`. In the AI proxy, log every failure and every fallback:
`logger.with({ requestId: request.id }).error('backend.ai', 'Anthropic timeout, used fallback', { era, ms })`.
Rules for 429, 401 and timeouts already exist in the playbook.

**Achour (CI):** coverage is in `backend/coverage/lcov.info` and includes `shared/telemetry.ts`.
The console (`backend/admin/*.js`) is plain browser JS without unit tests: add `sonar.coverage.exclusions=backend/admin/**`.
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
| GET | `/innovations?era=`, `/components` | | Game content. |
| GET / POST | `/progress/:playerId` | | Player progress. |
| POST / GET | `/score`, `/score?era=` | | Casse-site results; a won round unlocks the era's component. |
| GET | `/debug/error?kind=handler\|db` | | Only with `ENABLE_DEBUG_ROUTES=true`. |

"Admin ✓" routes need header `x-admin-token` when `ADMIN_TOKEN` is set. Every response carries `x-request-id`.
Types for every body and response are in [`../shared/types.ts`](../shared/types.ts).
