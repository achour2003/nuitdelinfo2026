locals {
  milestones = {
    "M0 · Fondations"      = "H+0 → H+1 : repo, CI, protection de main, squelettes backend/frontend, types partagés."
    "M1 · Build parallèle" = "H+1 → H+4 : chaque zone avance contre sa checklist docs/defis.md."
    "M2 · Intégration"     = "H+4 → H+6 : compagnon + mini-jeu dans les scènes, IA réelle branchée, déploiement continu."
    "M3 · Démo"            = "H+6 → clôture : checklist globale, répétition jury, Quality Gate vert."
  }
}

resource "github_repository_milestone" "this" {
  for_each = local.milestones

  owner       = var.owner
  repository  = github_repository.this.name
  title       = each.key
  description = each.value
  due_date    = var.milestone_due_date
}
