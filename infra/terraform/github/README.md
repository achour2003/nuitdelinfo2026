# Terraform — configuration du dépôt GitHub (IaC)

Gère en code : paramètres du repo (rebase-merge only, suppression des branches mergées),
branche par défaut `main`, **protection de `main`**, labels, milestones, alertes Dependabot.

```bash
export GITHUB_TOKEN=$(gh auth token)   # scope repo requis
terraform init
terraform plan
terraform apply
```

- **Bootstrap** (premier apply, avant que la CI n'ait tourné) :
  `terraform apply -var enable_branch_protection=false`, pousser la base, puis `terraform apply`.
- **Ajouter le Quality Gate Sonar** comme check requis, après le premier run du workflow Toyota :
  `terraform apply -var 'sonar_check=SonarCloud Code Analysis'` (nom exact visible dans l'onglet Checks d'une PR).
- État local (`terraform.tfstate`, gitignoré) : un seul opérateur. Ne pas modifier ces réglages
  à la main dans l'UI GitHub — sinon `terraform plan` montrera la dérive.
