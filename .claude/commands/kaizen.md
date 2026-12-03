---
description: Disciplined Kaizen commit (TPS défi) — small, tested, conventional, green.
---

Make a small, production-disciplined commit for the current changes (Toyota TPS style).

Steps:
1. Run `git status` and `git diff` to see what changed. If the change is large, suggest
   splitting it into smaller commits.
2. Run the test suite for the affected project (`vitest run --coverage`). Do NOT commit if tests fail — fix first.
3. Stage the relevant files (not everything blindly).
4. Write a **Conventional Commits** message: `type(scope): summary` — the CI rejects anything else
   (types: feat, fix, test, chore, docs, refactor, ci, perf, build, revert;
   scope = copilote|mascotte|casse-site|logs|backend|frontend|3d|shared|ci|infra|obs|docs|deps).
   If the branch is `type/N-slug`, add `Refs #N` in the commit body (the PR, not the commit, carries `Closes #N`).
5. Never commit on `main` (it is protected) — work on a `type/N-slug` branch.
6. Commit. Show the running count with `infra/scripts/kaizen-stats.sh` (goal ≥20, steady cadence)
   and remind that `main` must stay green. When the feature is ready, suggest `/pr`.

$ARGUMENTS can be a short description of the change to put in the message.
