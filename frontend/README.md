# Frontend — Le Musée du Temps

React + Vite + TypeScript + Babylon.js. Owner: Amine (défis B, C + 3D scenes).

```bash
npm install
npm run dev        # http://localhost:5173 (proxies /api/* to the backend on :3000, prefix stripped)
npm test           # Vitest
npm run coverage   # LCOV in coverage/lcov.info (for SonarCloud)
npm run build      # typecheck + production build
```

> Windows: run the commands from a terminal whose path starts with `D:\` (upper case).
> A lower-case `d:\` cwd makes Vitest load itself twice ("failed to find the current suite").

## Where things are

| Folder | What | Défi |
|---|---|---|
| `src/scenes/` | `MuseumWorld.ts` (one Babylon scene, first-person camera, era swap, cinematic cues), `eraConfig.ts`, `exhibitModels.ts`, `cinematics.ts`, `LiteRoom.tsx` (2.5D fallback) | 3D |
| `src/companion/` | Tiko: face (`Tiko.tsx`), reactions, persisted settings, offline brain (`fallbackBrain.ts`), panel | A + B |
| `src/minigames/` | `breakoutEngine.ts` (pure, tested) + `Breakout.tsx` "Casse-Temps", `Quiz.tsx` | C |
| `src/game/` | museum content (`eras.ts`), progress reducer, persistence | — |
| `src/lib/` | `logger.ts` (errors → `POST /logs`), `api.ts` (backend client, no API key) | D |
| `src/pages/` | Home (copilot entry point), Museum, "Comment marche Tiko" | A |

## Backend contract expected (Abdelhamid / Oussama)

All calls go through the relative `/api` prefix (`VITE_API_BASE`, default `/api`).

- `POST /ai/ask` `{ question, era, context? }` → `{ answer, usedAI, calls }`
- `POST /logs` one `{ timestamp, level, component, message, context? }` per request
- `POST /progress` `{ currentEra, componentsEarned, aiEnabled, discovered }`
- `POST /score` `{ game, score, won, era }`

Every call degrades gracefully: if the backend is down, the game is still fully playable
(scripted Tiko, progress in localStorage, logs buffered and re-sent later).

## Controls

ZQSD / WASD / arrows to move, drag or click-to-lock to look, **E** examine, **L** exhibit
list (no 3D navigation needed), **H** hint, **T** talk to Tiko, **M** mute Tiko, **Esc** skip cinematic.
