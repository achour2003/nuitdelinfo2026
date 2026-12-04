#!/usr/bin/env bash
# Tests de next-version.sh sur des dépôts git jetables.  Usage : infra/scripts/next-version.test.sh
set -euo pipefail

script="$(cd "$(dirname "$0")" && pwd)/next-version.sh"
fails=0

repo() {
  cd "$(mktemp -d)"
  git init -q -b main
  git config user.email ci@example.invalid
  git config user.name ci
}
commit() { git commit -q --allow-empty -m "$1" ${2:+-m "$2"}; }
expect() {
  local got
  got=$("$script")
  if [ "$got" = "$1" ]; then echo "ok   - $2 → '${got}'"; else echo "FAIL - $2 : attendu '$1', obtenu '$got'"; fails=$((fails + 1)); fi
}

repo; commit "chore: init"; git tag v0.3.0; commit "feat(3d): era rooms"; commit "fix(logs): keep component"
expect 0.4.0 "feat + fix → MINOR"

repo; commit "chore: init"; git tag v0.3.0; commit "fix(ci): scope gitleaks"; commit "perf(3d): smaller textures"
expect 0.3.1 "fix + perf → PATCH"

repo; commit "chore: init"; git tag v0.3.0; commit "docs: runbook"; commit "ci: cache"; commit "chore(deps): bump"
expect "" "docs/ci/chore → pas de release"

repo; commit "chore: init"; git tag v0.3.0; commit "feat(api)!: rename routes"
expect 0.4.0 "rupture en 0.x → MINOR"

repo; commit "chore: init"; git tag v1.2.3; commit "fix: x" "BREAKING CHANGE: drops /v1"
expect 2.0.0 "BREAKING CHANGE en 1.x → MAJOR"

repo; commit "chore: init"; git tag v0.3.0; echo 0.5.0 > VERSION; git add VERSION; commit "chore(release): bump version to 0.5.0"
expect 0.5.0 "VERSION monté à la main au-delà du tag → gagne"

repo; echo 0.3.0 > VERSION; git add VERSION; commit "chore: init"; git tag v0.3.0; commit "feat: x"
expect 0.4.0 "VERSION égal au tag → calcul par les commits"

repo; commit "feat: first"
expect 0.1.0 "aucun tag → part de 0.0.0"

repo; commit "chore: init"; git tag v0.3.0; commit "feature: not conventional"; commit "Merge pull request #1"
expect "" "sujets non conventionnels ignorés"

if [ "$fails" -ne 0 ]; then echo "$fails échec(s)"; exit 1; fi
echo "tous les tests passent"
