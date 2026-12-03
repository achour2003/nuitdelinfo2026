#!/usr/bin/env bash
# Déploiement sur le VPS — exécuté dans /opt/museum (appelé par le workflow cd ou à la main).
#   ./scripts/deploy.sh deploy <tag>   déploie le tag (SHA) puis vérifie la santé ; rollback auto si KO
#   ./scripts/deploy.sh rollback       revient au tag précédent
#   ./scripts/deploy.sh status         état des services
# Variables : SERVICES="backend frontend" (services applicatifs présents), IMAGE_PREFIX.
set -euo pipefail
cd "$(dirname "$0")/.."

ENV_FILE=.env
STATE_CUR=.deployed_tag
STATE_PREV=.previous_tag
HEALTH_TIMEOUT=${HEALTH_TIMEOUT:-120}

log() { printf '%s [deploy] %s\n' "$(date -u +%FT%TZ)" "$*"; }
die() { log "ERREUR: $*"; exit 1; }

[ -f "$ENV_FILE" ] || die "$ENV_FILE absent (lancer le playbook Ansible d'abord)"

set_env() { # set_env KEY VALUE — met à jour .env pour que les commandes manuelles restent cohérentes
  if grep -q "^$1=" "$ENV_FILE"; then sed -i "s|^$1=.*|$1=$2|" "$ENV_FILE"; else echo "$1=$2" >> "$ENV_FILE"; fi
}
get_env() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- || true; }

prepare() {
  mkdir -p secrets observability/prometheus/targets backups
  [ -s secrets/discord_webhook ] || echo "https://discord.com/api/webhooks/0/not-configured" > secrets/discord_webhook
  local domain; domain=$(get_env DOMAIN)
  if [ -n "$domain" ]; then
    printf '[{"targets":["https://%s/","https://%s/api/health","https://grafana.%s/api/health"],"labels":{"probe":"public"}}]\n' \
      "$domain" "$domain" "$domain" > observability/prometheus/targets/public.json
  fi
  [ -n "${IMAGE_PREFIX:-}" ] && set_env IMAGE_PREFIX "$IMAGE_PREFIX"
  if [ -n "${SERVICES+x}" ]; then set_env COMPOSE_PROFILES "$(echo $SERVICES | tr ' ' ',')"; fi
}

wait_healthy() {
  local svc deadline status
  deadline=$(( $(date +%s) + HEALTH_TIMEOUT ))
  for svc in $(get_env COMPOSE_PROFILES | tr ',' ' '); do
    while :; do
      status=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "museum-$svc-1" 2>/dev/null || echo missing)
      case "$status" in
        healthy|running) log "$svc: $status"; break ;;
        unhealthy|exited|dead|missing) log "$svc: $status"; return 1 ;;
      esac
      [ "$(date +%s)" -lt "$deadline" ] || { log "$svc: timeout ($status)"; return 1; }
      sleep 3
    done
  done
}

up() {
  docker compose pull --quiet
  docker compose up -d --remove-orphans
  docker compose exec -T prometheus kill -HUP 1 2>/dev/null || true   # recharge règles + cibles
}

deploy() {
  local tag=${1:?tag requis}
  prepare
  local current; current=$(cat "$STATE_CUR" 2>/dev/null || true)
  log "déploiement $tag (actuel: ${current:-aucun}, services: $(get_env COMPOSE_PROFILES))"
  set_env IMAGE_TAG "$tag"
  if up && wait_healthy; then
    [ -n "$current" ] && [ "$current" != "$tag" ] && echo "$current" > "$STATE_PREV"
    echo "$tag" > "$STATE_CUR"
    docker image prune -af --filter "until=72h" >/dev/null || true
    log "OK — $tag en production"
  else
    log "healthcheck KO → rollback (Jidoka)"
    docker compose logs --tail 50 $(get_env COMPOSE_PROFILES | tr ',' ' ') || true
    if [ -n "$current" ]; then
      set_env IMAGE_TAG "$current"; up; wait_healthy || true
      log "rollback vers $current effectué"
    fi
    exit 1
  fi
}

rollback() {
  local prev; prev=$(cat "$STATE_PREV" 2>/dev/null) || die "pas de version précédente"
  log "rollback manuel vers $prev"
  set_env IMAGE_TAG "$prev"; up; wait_healthy
  cp "$STATE_CUR" "$STATE_PREV"; echo "$prev" > "$STATE_CUR"
}

case "${1:-status}" in
  deploy)   deploy "${2:-}" ;;
  rollback) rollback ;;
  status)   echo "en prod: $(cat $STATE_CUR 2>/dev/null || echo -) · précédent: $(cat $STATE_PREV 2>/dev/null || echo -)"; docker compose ps ;;
  *) die "usage: $0 deploy <tag> | rollback | status" ;;
esac
