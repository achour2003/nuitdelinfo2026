#!/usr/bin/env bash
# next-version.sh — calcule la prochaine version SemVer à partir des Conventional Commits.
#
# Règles (docs/devops.md §4 « Versions ») :
#   - commits depuis le dernier tag vX.Y.Z :
#       type!: … ou « BREAKING CHANGE » → MAJOR (MINOR tant que la version est 0.x)
#       feat                             → MINOR
#       fix, perf                        → PATCH
#       autres (docs, ci, chore, …)      → pas de release
#   - si le fichier VERSION a été monté à la main au-delà du dernier tag, il gagne.
#
# Sortie : la version à publier (ex. 0.4.0) sur stdout, ou rien s'il n'y a rien à publier.
# Usage  : infra/scripts/next-version.sh [ref]   (ref par défaut : HEAD)
set -euo pipefail

ref="${1:-HEAD}"
semver='^[0-9]+\.[0-9]+\.[0-9]+$'

# Dernier tag SemVer atteignable depuis ref (v0.0.0 si aucun).
last_tag=$(git tag --merged "$ref" --list 'v[0-9]*.[0-9]*.[0-9]*' | sed 's/^v//' | grep -E "$semver" | sort -V | tail -1 || true)
last="${last_tag:-0.0.0}"
IFS=. read -r major minor patch <<<"$last"

# Version demandée à la main dans le fichier VERSION (optionnelle).
file_v=$(git show "$ref:VERSION" 2>/dev/null | tr -d '[:space:]' || true)

newest() { printf '%s\n%s\n' "$1" "$2" | sort -V | tail -1; }

if [[ "$file_v" =~ $semver ]] && [ "$file_v" != "$last" ] && [ "$(newest "$file_v" "$last")" = "$file_v" ]; then
  echo "$file_v"
  exit 0
fi

# Plage des commits à analyser.
if [ -n "$last_tag" ]; then range="v$last_tag..$ref"; else range="$ref"; fi

bump=none
rank() { case "$1" in major) echo 3 ;; minor) echo 2 ;; patch) echo 1 ;; *) echo 0 ;; esac; }
raise() { if [ "$(rank "$1")" -gt "$(rank "$bump")" ]; then bump="$1"; fi; }

while IFS= read -r -d $'\x1e' msg; do
  msg="${msg#$'\n'}"            # git log sépare les enregistrements par un saut de ligne
  subject="${msg%%$'\n'*}"
  if [[ "$subject" =~ ^[a-z]+(\([a-z0-9._/-]+\))?!: ]] || grep -q '^BREAKING[ -]CHANGE:' <<<"$msg"; then
    raise major
  elif [[ "$subject" =~ ^feat(\([a-z0-9._/-]+\))?: ]]; then
    raise minor
  elif [[ "$subject" =~ ^(fix|perf)(\([a-z0-9._/-]+\))?: ]]; then
    raise patch
  fi
done < <(git log --format='%B%x1e' "$range")

# En 0.x, une rupture ne fait monter que MINOR (SemVer §4 : l'API n'est pas encore stable).
if [ "$bump" = major ] && [ "$major" = 0 ]; then bump=minor; fi

case "$bump" in
  major) echo "$((major + 1)).0.0" ;;
  minor) echo "$major.$((minor + 1)).0" ;;
  patch) echo "$major.$minor.$((patch + 1))" ;;
  none)  : ;;
esac
