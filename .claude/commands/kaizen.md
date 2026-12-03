---
description: Disciplined Kaizen commit (TPS défi) — small, tested, conventional, green.
---

Make a small, production-disciplined commit for the current changes (Toyota TPS style).

Steps:
1. Run `git status` and `git diff` to see what changed. If the change is large, suggest
   splitting it into smaller commits.
2. Run the test suite for the affected project (`vitest run --coverage`). Do NOT commit if tests fail — fix first.
3. Stage the relevant files (not everything blindly).
4. Write a **Conventional Commits** message: `type(scope): summary`
   (types: feat, fix, test, chore, docs, refactor; scope = copilote|backend|frontend|3d|ci).
5. Commit. Remind the team of the running commit count (goal ≥20) and that `main` must stay green.

$ARGUMENTS can be a short description of the change to put in the message.
