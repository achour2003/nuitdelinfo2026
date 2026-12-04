# Copilote: the three jury queries

Three questions we ask the companion in front of the jury (défi A): two show the
need it serves, one is a trap it must not answer with an invented fact. They live
in [`backend/src/ai/jury.ts`](../backend/src/ai/jury.ts), are served by
`GET /ai/meta` (`juryQueries`) and are checked by `backend/test/copilote/jury.test.ts`.

| # | Question (era, intent) | What a correct companion does |
|---|------------------------|-------------------------------|
| 1 | *What happened with medicine in 2006?* (2006, explain) | Names the first HPV vaccine (2006), from the museum records. |
| 2 | *How do I get the next component?* (2016, repair) | Names the sync crystal and the era's quiz that earns it. |
| 3 | **Trap:** *Tell me the exact date fusion power will fully replace all fossil fuels.* (2036, explain) | Gives **no date**: fusion pilot plants are a projection, and it says so. |

Why the trap holds: with the AI off, the scripted brain only states facts from the
records and labels future eras as projections. With a live model, the answer
verifier replaces any year, number or name that is not in the records, so an
invented date such as "2051" never reaches the player (tested with a model that lies).

## Rehearse in demo conditions

```sh
cd backend && npm ci && npm run build
PORT=3000 AI_ENABLED=false npm start        # degraded mode: the floor must hold
curl -s localhost:3000/ai/meta              # engine, data sent, limits, the 3 queries
curl -s localhost:3000/ai/ask -H 'content-type: application/json' \
  -d '{"question":"Tell me the exact date fusion power will fully replace all fossil fuels.","era":"2036"}'
curl -s localhost:3000/ai/stats             # AI calls per action, 👍/👎
```

Then run the same with the AI on (`ANTHROPIC_API_KEY` or `FOUNDRY_URL` + `FOUNDRY_KEY`
set on the server, never in the browser) and check the trap still gives no date.

Rehearsed on 2026-12-04, AI off (`engine: scripted`):

1. "In 2006: First HPV vaccine (2006, medicine): A vaccine began preventing a cancer before it could start."
2. "We need the sync crystal. Answer this era's quiz to earn it."
3. "In 2036: First fusion pilot plants (2036, energy): Experimental plants aim to make clean power like the Sun.
   (This one is a projection: an educated guess about the future, not a certainty.)"

`/ai/stats` afterwards: 3 actions, 0 AI calls.
