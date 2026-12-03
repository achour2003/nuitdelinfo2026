locals {
  labels = {
    # Défis (le jury)
    "defi:copilote"   = { color = "8E44AD", description = "Défi A — Copilote Responsable (cerveau du robot)" }
    "defi:mascotte"   = { color = "E67E22", description = "Défi B — Mascotte d'antan (visage du robot)" }
    "defi:casse-site" = { color = "F1C40F", description = "Défi C — Casse-site (mini-jeu breakout)" }
    "defi:cafe-logs"  = { color = "6F4E37", description = "Défi D — Un café, deux sucres (erreurs & logs)" }
    "defi:tps"        = { color = "EB0A1E", description = "Défi E — Développez façon TPS (qualité, Kaizen)" }

    # Zones
    "area:backend"       = { color = "1D76DB", description = "Fastify, API, SQLite" }
    "area:frontend"      = { color = "0E8A16", description = "React, UI, accessibilité" }
    "area:3d"            = { color = "5319E7", description = "Babylon.js, scènes, assets" }
    "area:devops"        = { color = "000000", description = "CI/CD, infra, VPS, outillage" }
    "area:observability" = { color = "F9A825", description = "Logs, métriques, dashboards, alertes" }
    "area:security"      = { color = "B60205", description = "Secrets, CVE, durcissement" }

    # Types
    "type:feat"  = { color = "A2EEEF", description = "Nouvelle fonctionnalité" }
    "type:bug"   = { color = "D73A4A", description = "Quelque chose ne marche pas" }
    "type:chore" = { color = "EDEDED", description = "Maintenance, outillage" }
    "type:docs"  = { color = "0075CA", description = "Documentation" }

    # Priorités
    "prio:P0" = { color = "B60205", description = "Bloque les autres — à faire d'abord" }
    "prio:P1" = { color = "D93F0B", description = "Nécessaire pour la démo" }
    "prio:P2" = { color = "FBCA04", description = "Bonus" }

    # Flux TPS
    "andon"      = { color = "FF0000", description = "Ligne arrêtée : main rouge ou démo en danger — tout le monde aide" }
    "kaizen"     = { color = "C2E0C6", description = "Amélioration du process (issue de rétro)" }
    "blocked"    = { color = "000000", description = "Bloqué par une dépendance ou une info manquante" }
    "needs-info" = { color = "D876E3", description = "Information à fournir" }
    "no-issue"   = { color = "CCCCCC", description = "PR triviale sans issue liée (exception à la politique)" }

    # Taille de PR (posé par la CI pr-policy)
    "size/XS" = { color = "C2E0C6", description = "< 30 lignes" }
    "size/S"  = { color = "9BE29B", description = "< 100 lignes" }
    "size/M"  = { color = "FBCA04", description = "< 400 lignes" }
    "size/L"  = { color = "F9A825", description = "< 800 lignes — envisager de découper" }
    "size/XL" = { color = "B60205", description = "≥ 800 lignes — bloqué, à découper" }

    # Dependabot
    "dependencies" = { color = "0366D6", description = "Mise à jour de dépendances" }
  }
}

# Autoritatif : les labels par défaut de GitHub non listés ici sont supprimés.
resource "github_issue_labels" "this" {
  repository = github_repository.this.name

  dynamic "label" {
    for_each = local.labels
    content {
      name        = label.key
      color       = label.value.color
      description = label.value.description
    }
  }
}
