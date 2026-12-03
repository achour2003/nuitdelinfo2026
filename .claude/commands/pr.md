---
description: Open a policy-compliant Pull Request for the current branch (TPS rules, auto-closes its issue).
---

Open a Pull Request for the current branch that passes `.github/workflows/pr-policy.yml` on the first try.
Rules: `docs/devops.md` §3. $ARGUMENTS may contain the issue number.

Steps:
1. `git status` — refuse if on `main` or if there are uncommitted changes (suggest `/kaizen` first).
2. Find the linked issue: from $ARGUMENTS, else from the branch name (`type/N-slug` → N), else ask.
   Read it with `gh issue view N` to reuse its title/labels/milestone.
3. Check every commit since `origin/main` is a Conventional Commit (`git log --format=%s origin/main..HEAD`).
   If not, stop and explain how to reword — do not force-push without the user's OK.
4. Run the affected project's tests (`npm test -- --coverage`). Do not open the PR if red.
5. Diff size (`git diff --shortstat origin/main...HEAD`): > 800 lines → propose splitting instead.
6. `git push -u origin HEAD`, then
   `gh pr create --title "<type(scope): summary>" --body-file <filled .github/pull_request_template.md>`
   with **`Closes #N`** in the body, `--label` copied from the issue, `--milestone` from the issue,
   `--assignee @me`. CODEOWNERS are requested automatically.
7. Print the PR URL and remind: rebase-merge only, after green `ci-ok` + `pr-policy` + Sonar and 1 approval.
