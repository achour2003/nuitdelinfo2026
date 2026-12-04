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
`CLIENT_LOGS_PER_MINUTE`, `LOG_RETENTION_DAYS`.

## Routes

| Route | What |
|---|---|
| `GET /health` | `{ status: 'ok', time }` for healthchecks and the automatic rollback |
| `GET /metrics` | Prometheus metrics; 404 when the request came through the proxy (`X-Forwarded-For`) |
| `POST /logs` | One browser error `{ level, component: 'frontend[.zone]', message, context?, timestamp? }` → 201 |
| `POST /logs/batch` | `{ sessionId, entries[≤25] }` → 202; also `text/plain` for `navigator.sendBeacon` |
| `GET /logs` | Admin. Filters: `since`, `until`, `days`, `component`, `level`, `requestId`, `sessionId`, `q`, `limit` |
| `GET /logs/trace/:sessionId` | Admin. Everything one browser tab did, oldest first |

## Errors and logs (défi D)

Every backend module logs through one `Logger` (`error`/`warn`/`info`, a `component` such as
`backend.db`, a message and a context). Entries land in SQLite (`logs` table) **and** on stdout as JSON.
Failed requests are logged by the Fastify error handler: validation and 4xx as `warn`, 5xx as `error`
under `backend.http`, or `backend.db` with the SQL when a query failed. The client only ever sees
`{ error, requestId }`. The browser may only report `frontend.*` components, and one IP may send at most
`CLIENT_LOGS_PER_MINUTE` entries.


Every response carries an `x-request-id` header. A well-formed `x-request-id` sent by the
browser is reused, so a frontend error and the backend's log of the same call can be joined.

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
