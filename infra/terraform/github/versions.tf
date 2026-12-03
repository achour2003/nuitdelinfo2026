terraform {
  required_version = ">= 1.6"
  required_providers {
    github = {
      source  = "integrations/github"
      version = "~> 6.4"
    }
  }
  # État local (gitignoré) : un seul opérateur (Achour). Voir README.md.
}

provider "github" {
  owner = var.owner
  # Jeton lu depuis GITHUB_TOKEN :  export GITHUB_TOKEN=$(gh auth token)
}
