output "repository_url" {
  value = github_repository.this.html_url
}

output "milestones" {
  description = "Titre → numéro (utilisé par infra/scripts/bootstrap-issues.sh)."
  value       = { for k, m in github_repository_milestone.this : k => m.number }
}

output "required_checks_on_main" {
  value = var.enable_branch_protection ? compact(concat(var.required_checks, [var.sonar_check])) : []
}
