variable "owner" {
  description = "Propriétaire du dépôt GitHub."
  type        = string
  default     = "achour2003"
}

variable "repository" {
  description = "Nom du dépôt."
  type        = string
  default     = "nuitdelinfo2026"
}

variable "enable_branch_protection" {
  description = "Active la protection de main (désactiver uniquement pendant le bootstrap initial)."
  type        = bool
  default     = true
}

variable "required_approvals" {
  description = "Nombre d'approbations requises avant merge."
  type        = number
  default     = 1
}

variable "required_checks" {
  description = "Checks CI requis sur main (noms des jobs)."
  type        = list(string)
  default     = ["ci-ok", "pr-policy"]
}

variable "sonar_check" {
  description = "Nom exact du check SonarCloud (Quality Gate) à exiger — renseigner une fois le workflow Toyota passé une première fois (ex. \"SonarCloud Code Analysis\"). Vide = non exigé."
  type        = string
  default     = ""
}

variable "enforce_admins" {
  description = "Les admins (Achour) sont aussi soumis à la protection — TPS : personne au-dessus du standard."
  type        = bool
  default     = true
}

variable "milestone_due_date" {
  description = "Échéance des milestones (fin de la Nuit de l'Info)."
  type        = string
  default     = "2026-12-04"
}
