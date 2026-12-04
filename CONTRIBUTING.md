# Contribuer — la ligne de production

Version courte du standard. Le détail (pourquoi, TPS, contrat d'exploitation) est dans
[`docs/devops.md`](docs/devops.md).

## En 7 étapes
1. **Prends une issue** (assignée à toi, ou crée-la avec un template). Pas d'issue = pas de code.
2. **Branche** depuis `main` à jour :
   ```bash
   git switch main && git pull
   git switch -c feat/12-ai-fallbacks      # <type>/<n°issue>-<slug>
   ```
3. **Commits petits et verts** (`/kaizen` dans Claude Code) :
   ```
   feat(copilote): add scripted fallbacks for era 2006
   fix(logs): keep component name on frontend errors
   ```
   Types : `feat fix chore docs test refactor ci perf build revert` ·
   Scopes : `copilote mascotte casse-site logs backend frontend 3d shared ci infra obs docs deps`.
   Le **type fait la version** : au merge, `feat` → MINOR, `fix`/`perf` → PATCH (tag `vX.Y.Z` auto).
   Ne touche pas au fichier `VERSION`.
4. **Tests avant de pousser** : `npm test -- --coverage` dans le projet touché.
5. **PR** (template auto) : titre = Conventional Commit, corps avec **`Closes #12`**.
   ```bash
   git push -u origin HEAD
   gh pr create --fill --body "Closes #12"
   ```
6. **CI verte + 1 approbation.** Corrige les retours, résous les conversations.
7. **Rebase and merge** (seule méthode autorisée). L'issue se ferme toute seule, la branche est supprimée,
   le CD déploie.

## Interdits (bloqués par la CI ou la protection de `main`)
- Pousser directement sur `main`, force-push sur `main`.
- Commiter un secret (`.env`, clé API) → gitleaks bloque. Si ça arrive : **révoquer la clé** d'abord.
- PR sans issue liée, titre non conventionnel, PR > 800 lignes.
- Merger avec la CI ou le Quality Gate rouge.

## `main` est rouge ? → Andon
Issue avec le label `andon`, message à l'équipe, on répare avant toute nouvelle feature.
