#!/usr/bin/env bash
# Sauvegarde / restauration de la base SQLite du backend (cron Ansible : 03:00 chaque nuit).
#   ./scripts/backup.sh              sauvegarde + rotation (7 jours)
#   ./scripts/backup.sh restore FILE restaure FILE (arrête le backend le temps de la copie)
set -euo pipefail
cd "$(dirname "$0")/.."
DEST=backups; KEEP_DAYS=${KEEP_DAYS:-7}
mkdir -p "$DEST"

if [ "${1:-}" = restore ]; then
  f=${2:?fichier requis}; [ -f "$f" ] || { echo "$f introuvable"; exit 1; }
  docker compose stop backend
  docker run --rm -v museum_backend-data:/data -v "$(realpath "$f")":/restore.db:ro alpine cp /restore.db /data/museum.db
  docker compose start backend && echo "restauré depuis $f"
  exit 0
fi

out="$DEST/museum-$(date +%Y%m%d-%H%M).db"
# .backup SQLite = copie cohérente même si l'app écrit (pas de cp à chaud).
docker run --rm -v museum_backend-data:/data:ro -v "$PWD/$DEST":/out alpine \
  sh -c "apk add --no-cache sqlite >/dev/null && [ -f /data/museum.db ] && sqlite3 /data/museum.db \".backup /out/$(basename "$out")\" || echo 'pas de base (encore)'"
find "$DEST" -name 'museum-*.db' -mtime +"$KEEP_DAYS" -delete
echo "$(date -u +%FT%TZ) backup → $out"
