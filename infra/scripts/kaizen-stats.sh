#!/usr/bin/env bash
# Tableau de bord Kaizen (défi TPS) : cadence des commits, auteurs, conformité Conventional Commits.
#   infra/scripts/kaizen-stats.sh [depuis]   ex. "2026-12-03 16:00"  (défaut : 24 h)
set -euo pipefail
since=${1:-"24 hours ago"}
ref=${REF:-origin/main}
git fetch -q origin 2>/dev/null || true
git rev-parse -q --verify "$ref" >/dev/null || ref=HEAD
re='^(feat|fix|chore|docs|test|refactor|ci|perf|build|revert|style)(\([a-z0-9-]+\))?!?: '

total=$(git rev-list --count --since="$since" "$ref")
ok=$(git log --since="$since" --format=%s "$ref" | grep -Ec "$re" || true)
echo "═══ Kaizen — $ref depuis « $since » ═══"
echo "Commits : $total   (objectif ≥ 20)   $( [ "$total" -ge 20 ] && echo '✅' || echo "⏳ encore $((20-total))")"
[ "$total" -gt 0 ] && echo "Conventional Commits : $ok/$total ($(( ok*100/total ))%)"
echo; echo "── Par auteur ──"
git shortlog -sn --since="$since" "$ref" | cat
echo; echo "── Cadence (commits / heure) — Heijunka : viser une ligne régulière ──"
git log --since="$since" --format='%ad' --date=format:'%d/%m %Hh' "$ref" | sort | uniq -c | \
  awk '{ bar=""; for(i=0;i<$1;i++) bar=bar"█"; printf "%s %s  %-20s %d\n", $2, $3, bar, $1 }'
echo; echo "── Par type ──"
git log --since="$since" --format=%s "$ref" | sed -nE 's/^([a-z]+)(\(.*\))?!?: .*/\1/p' | sort | uniq -c | sort -rn
