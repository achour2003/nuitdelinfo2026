# Backend: Museum of Time

Node 20 + Fastify + TypeScript. SQLite through `sql.js` (WebAssembly, so no native build on Windows).
Owner: Abdelhamid.

```bash
cd backend
npm install
cp .env.example .env     # optional
npm run dev              # http://localhost:3001
npm test                 # or: npm run test:coverage  (writes coverage/lcov.info for SonarCloud)
npm run typecheck
```

## Routes

| Method | Path | What |
|---|---|---|
| GET  | `/health` | `{ status: 'ok' }` |
| POST | `/logs` | Frontend reports an error. Body: `{ level, component, message, context? }`. Only `frontend*` components are accepted. |
| GET  | `/logs?days=&since=&component=&level=&limit=` | Newest first. Needs header `x-admin-token` if `ADMIN_TOKEN` is set. |
| GET  | `/innovations?era=` | Seed innovations (all, or one era). |
| GET  | `/components` | The 4 repair components. |
| GET  | `/progress/:playerId` | Saved progress, or a fresh one starting in 2006. |
| POST | `/progress/:playerId` | Partial update: `{ currentEra?, componentsEarned?, aiEnabled? }`. |
| POST | `/score` | Casse-site result `{ playerId, era, score, bricksBroken, durationMs, won }`. A won round unlocks the era's component and moves to the next era. |
| GET  | `/score?era=&limit=` | Best scores for an era. |
| GET  | `/debug/error?kind=handler\|db` | Only with `ENABLE_DEBUG_ROUTES=true`: triggers a real error for the défi D demo. |

Types for every body and response are in [`../shared/types.ts`](../shared/types.ts).

## Logging (défi D)

Every entry: `{ id, timestamp, level, component, message, context }`, stored in the `logs` table.

- **Backend handler errors**: caught by the Fastify error handler → `backend.http`, with method, URL, status, request id and stack. The client only gets `Internal server error` plus the `requestId`, which matches the log entry.
- **Database errors**: every failed statement throws `DbError` → `backend.db`, with the SQL.
- **Rejected requests** (validation): `warn` under `backend.http`.
- **Crashes outside requests**: `unhandledRejection` / `uncaughtException` handlers in `server.ts`.
- **Frontend errors**: `POST /logs` (Amine's `lib/logger.ts`).
- **AI errors**: Oussama, use the logger from `buildApp()`:
  `logger.error('backend.ai', 'Anthropic timeout, used fallback', { era, ms })`.

The logger never throws. If the store itself fails, the entry goes to the console instead.

Demo: `GET /debug/error?kind=db`, then open `/admin/logs` filtered on `backend.db`.
