---
description: Verify a défi against its Definition-of-Done checklist before calling it done.
---

Verify défi **$ARGUMENTS** (A=Copilote, B=Mascotte, C=Casse-site, D=Logs, E=TPS) against its checklist.

Steps:
1. Read the matching section in `docs/defis.md`.
2. For each checkbox, inspect the code / config / routes and judge: **PASS / PARTIAL / FAIL**,
   with the file or command that proves it. Be strict — a PARTIAL scores zero with the jury.
3. List concrete next actions for anything not PASS, smallest-first.
4. If every box is PASS, say so plainly and suggest running `/kaizen` to commit, then updating
   the checkboxes in `docs/defis.md`.
