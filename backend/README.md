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

Settings come from the environment (see [`.env.example`](.env.example)): `PORT` (3000), `HOST`, `CORS_ORIGIN`.

## Routes

| Route | What |
|---|---|
| `GET /health` | `{ status: 'ok', time }` for healthchecks and the automatic rollback |

Every response carries an `x-request-id` header. A well-formed `x-request-id` sent by the
browser is reused, so a frontend error and the backend's log of the same call can be joined.

Why esbuild and not `tsc`: the code imports without file extensions (`moduleResolution: Bundler`)
and reaches into `../shared`, which plain `tsc` output cannot run in Node. `tsc --noEmit` still type-checks.
