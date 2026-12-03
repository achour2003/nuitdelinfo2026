#!/usr/bin/env bash
# À lancer après CHAQUE changement sur le cluster : les voisins doivent toujours répondre.
set -u
fail=0
for url in https://softpaw.online https://astro.84-46-249-140.sslip.io https://museum.84-46-249-140.sslip.io/api/health; do
  code=$(curl -s -o /dev/null -m 15 -w '%{http_code}' "$url" || echo 000)
  case "$url" in *museum*) note="(nous)";; *) note="(voisin — DOIT être 2xx/3xx)";; esac
  printf '%-55s %s %s\n' "$url" "$code" "$note"
  if [[ "$url" != *museum* && ! "$code" =~ ^[23] ]]; then fail=1; fi
done
[ "$fail" = 0 ] && echo "✅ voisins OK" || { echo "🚨 un voisin ne répond plus — prévenir Achour immédiatement"; exit 1; }
