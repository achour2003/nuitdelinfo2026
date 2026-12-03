# Le dépôt existe déjà : on l'importe au lieu de le créer.
import {
  to = github_repository.this
  id = var.repository
}

resource "github_repository" "this" {
  name        = var.repository
  description = "The Museum of Time — Nuit de l'Info 2026 · musée 3D interactif, compagnon IA, usine logicielle façon TPS"
  visibility  = "public" # exigé par le défi TPS

  has_issues   = true
  has_projects = true
  has_wiki     = false

  # Rebase uniquement : historique linéaire et chaque commit Kaizen conservé sur main.
  allow_merge_commit     = false
  allow_squash_merge     = false
  allow_rebase_merge     = true
  allow_auto_merge       = true
  delete_branch_on_merge = true
  allow_update_branch    = true

  topics = ["nuitdelinfo2026", "tps", "kaizen", "devops", "observability", "babylonjs", "fastify"]

  archive_on_destroy = true
  lifecycle {
    prevent_destroy = true
  }
}

resource "github_branch_default" "main" {
  repository = github_repository.this.name
  branch     = "main"
}

resource "github_repository_dependabot_security_updates" "this" {
  repository = github_repository.this.name
  enabled    = true

  depends_on = [github_repository_vulnerability_alerts.this]
}

resource "github_repository_vulnerability_alerts" "this" {
  repository = github_repository.this.name
  enabled    = true
}
