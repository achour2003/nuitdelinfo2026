# Jidoka : main ne reçoit que des PR vertes et relues.
resource "github_branch_protection" "main" {
  count = var.enable_branch_protection ? 1 : 0

  repository_id  = github_repository.this.node_id
  pattern        = "main"
  enforce_admins = var.enforce_admins

  required_linear_history         = true
  require_conversation_resolution = true
  allows_force_pushes             = false
  allows_deletions                = false

  required_status_checks {
    # strict=false : pas d'obligation de rebaser avant merge (flux lissé, Heijunka) ;
    # la CI tourne de toute façon sur main après chaque merge (Andon si rouge).
    strict   = false
    contexts = compact(concat(var.required_checks, [var.sonar_check]))
  }

  required_pull_request_reviews {
    required_approving_review_count = var.required_approvals
    dismiss_stale_reviews           = true
    require_code_owner_reviews      = true
  }

  depends_on = [github_branch_default.main]
}
