# devops.md — Usine logicielle façon TPS

Référence DevOps du projet. **Owner : Achour.** À charger quand une tâche touche la CI/CD,
les PR, le déploiement, Docker, l'observabilité ou le VPS.
Résumé court dans `CLAUDE.md` ; procédures d'incident dans `docs/runbook.md`.

---

## 1. Philosophie : les principes Toyota appliqués au code

Le défi TPS ne récompense pas les fonctionnalités mais **la qualité qui sort de la ligne**.
Chaque principe du Toyota Production System a une traduction concrète dans le repo :

| Principe TPS | Sens à l'usine | Chez nous (concret, vérifiable) |
|---|---|---|
| **Jidoka** (autonomation) | la machine s'arrête d'elle-même au premier défaut | la CI bloque le merge (`ci-ok`, `pr-policy`, Quality Gate Sonar) ; le CD fait un **rollback automatique** si le healthcheck échoue |
| **Andon** (corde d'arrêt) | n'importe qui tire la corde, toute la ligne s'arrête et aide | label `andon` sur une issue = `main` cassé ou démo en danger : **tout le monde arrête sa feature** et aide à réparer. Alertes Discord sur échec CI/CD/prod |
| **Poka-yoke** (anti-erreur) | un gabarit qui rend l'erreur impossible | templates d'issue/PR, nom de branche et titre de PR vérifiés par la CI, `.env` gitignoré, gitleaks sur chaque push, `main` protégé |
| **Kaizen** (amélioration continue) | petites améliorations, tous les jours | commits **petits, verts, fréquents** (`/kaizen`), ≥ 20 commits sur la nuit, rétro express à chaque milestone |
| **Juste-à-temps** | produire ce qui est demandé, quand c'est demandé | une issue = une branche = une PR courte (< 400 lignes) ; on ne construit pas ce qui n'a pas d'issue |
| **Heijunka** (lissage) | lisser la charge pour éviter les à-coups | cadence régulière de merges (viser ≥ 1 PR mergée / heure / personne) plutôt qu'un gros merge à 5 h du matin |
| **Genchi Genbutsu** (aller voir sur place) | on va constater le problème sur la ligne | on diagnostique sur les **faits** : dashboards Grafana, logs Loki, `/admin/logs`, pas sur des suppositions |
| **Standard work** | le standard est la base de l'amélioration | ce document + `CONTRIBUTING.md` sont le standard ; on l'améliore par PR, jamais en le contournant |
| **Respect des personnes** | l'humain au centre | revue bienveillante, on critique le code pas la personne, on aide celui qui tire l'Andon |

> Règle d'or : **arrêter la ligne coûte moins cher que livrer un défaut.**
> Une CI rouge sur `main` est un Andon : on la répare avant toute nouvelle feature.

---

## 2. Flux de travail (de l'issue au déploiement)

```
 Issue (template)  ──►  branche  ──►  commits Kaizen  ──►  PR (template)  ──►  CI + revue  ──►  rebase-merge sur main  ──►  CD  ──►  VPS
   labels, milestone      feat/12-…    type(scope): …       "Closes #12"      Jidoka           issue fermée auto          GHCR    healthcheck
                                                                                                                                    + rollback
```

1. **Pas de travail sans issue.** Prendre une issue assignée (ou en créer une avec un template).
2. **Branche** depuis `main` : `<type>/<n°issue>-<slug>` — ex. `feat/12-ai-fallbacks`.
   Types : `feat fix chore docs test refactor ci perf build`.
3. **Commits Kaizen** (Conventional Commits, vérifiés par la CI) :
   `type(scope): résumé à l'impératif` — scopes : `copilote mascotte casse-site logs backend frontend 3d shared ci infra obs docs deps`.
4. **PR** avec le template, titre au format Conventional Commits, corps contenant
   **`Closes #12`** → l'issue se **ferme automatiquement au merge**.
5. **CI verte + 1 approbation** (CODEOWNER pour `infra/` et `.github/`), conversations résolues.
6. **Rebase-merge** uniquement (historique linéaire, chaque commit Kaizen est conservé sur `main`
   → il compte pour la trajectoire du leaderboard Toyota). Branche supprimée automatiquement.
7. **CD** : le push sur `main` construit les images, les pousse sur GHCR, déploie sur le VPS,
   vérifie `/health` et **revient à la version précédente** si ça échoue.

---

## 3. Politique des Pull Requests (appliquée par `.github/workflows/pr-policy.yml`)

| Règle | Contrôle | Contournement |
|---|---|---|
| Titre au format `type(scope): résumé` | CI `pr-policy` | aucun |
| Corps contient `Closes #N` / `Fixes #N` / `Resolves #N` | CI `pr-policy` | label `no-issue` (doc triviale uniquement) |
| Tous les commits de la PR sont Conventional Commits | CI `pr-policy` | réécrire les commits (`git rebase -i`) |
| Nom de branche `type/N-slug` | CI `pr-policy` (avertissement) | — |
| Taille : label `size/XS…XL` posé automatiquement (hors lockfiles et dashboards générés) | CI `pr-policy` ; **XL (> 800 lignes) = échec** | découper la PR |
| Tests + couverture verts | CI `ci-ok` | aucun |
| Pas de secret dans le diff | CI `gitleaks` (dans `ci-ok`) | aucun — révoquer le secret |
| 1 approbation, CODEOWNERS sur `infra/` `.github/` | protection de branche | aucun |
| Quality Gate SonarCloud vert | protection de branche (check Sonar) | aucun |
| Conversations résolues | protection de branche | aucun |

**Revue** : relire en < 15 min, commenter avec des préfixes clairs —
`bloquant:` (à corriger), `suggestion:` (optionnel), `question:`. Approuver si rien de bloquant.

---

## 4. Gestion de projet (GitHub)

- **Milestones** = phases de la nuit : `M0 · Fondations`, `M1 · Build parallèle`,
  `M2 · Intégration`, `M3 · Démo`.
- **Labels** (gérés par Terraform, `infra/terraform/github/labels.tf`) :
  - `defi:*` — `copilote`, `mascotte`, `casse-site`, `cafe-logs`, `tps`
  - `area:*` — `backend`, `frontend`, `3d`, `devops`, `observability`, `security`
  - `type:*` — `feat`, `bug`, `chore`, `docs`
  - `prio:P0` (bloque les autres) · `prio:P1` (nécessaire pour la démo) · `prio:P2` (bonus)
  - `andon` (ligne arrêtée), `blocked`, `needs-info`, `kaizen`, `no-issue`, `size/*`, `dependencies`
- **Fermeture automatique** : une issue se ferme quand une PR contenant `Closes #N` est mergée
  sur `main` (ou quand un commit contenant `Closes #N` arrive sur `main`).
- **Versions (SemVer) — automatiques** : on **ne touche plus `VERSION`** dans les PR. À chaque merge
  sur `main`, `release.yml` lance `infra/scripts/next-version.sh`, qui lit les Conventional Commits
  depuis le dernier tag : `feat` → **MINOR**, `fix`/`perf` → **PATCH**, `type!:` ou `BREAKING CHANGE`
  → **MAJOR** (MINOR tant qu'on est en 0.x), les autres types (`docs`, `ci`, `chore`…) → pas de release.
  Il crée alors le tag **`vX.Y.Z`** et une GitHub Release (notes générées). `pr-policy` affiche
  l'aperçu de la version. **Source de vérité = le dernier tag.** Saut volontaire (ex. la version
  présentée au jury → **`1.0.0`**) : écrire la valeur dans `VERSION` dans une PR `chore(release)`, elle gagne
  si elle dépasse le dernier tag. `pr-policy` refuse une valeur non SemVer ou qui recule.
  *Pourquoi (Kaizen #88)* : un bump par PR créait un conflit sur `VERSION` à chaque merge (rebase,
  force-push, approbation perdue). Les images Docker portent le SHA **et** la version.
- **Rétro Kaizen** à la fin de chaque milestone (5 min) : 1 chose qui a ralenti → 1 issue `kaizen`.

---

## 5. Contrat d'exploitation (à respecter par backend et frontend)

C'est ce que l'infra suppose. **Si vous changez l'un de ces points, prévenez Achour (PR sur `infra/`).**

### Backend (`/backend`)
- `npm run build` → produit `dist/` ; `npm start` → `node dist/index.js`.
- Écoute sur `process.env.PORT` (défaut `3000`) et `0.0.0.0`.
- `GET /health` → `200 {"status":"ok"}` (pas d'appel IA ni de dépendance externe dedans).
- `GET /metrics` → format Prometheus (`prom-client` ou `fastify-metrics`) — non exposé publiquement.
- **Logs en JSON sur stdout**, une ligne par évènement (pino) avec au minimum :
  `{"time": "...ISO...", "level": "error|warn|info", "component": "ai|db|logs|http|frontend|…", "msg": "...", ...context}`.
  → `level` en **texte** (`formatters.level: (label) => ({ level: label })`), pas en nombre.
  Les erreurs frontend reçues sur `POST /logs` sont aussi écrites sur stdout avec `component: "frontend:<zone>"`.
- Base SQLite au chemin `process.env.DB_PATH` (défaut `./data/museum.db`) → volume persistant `/app/data`.
- `ANTHROPIC_API_KEY` et `AI_ENABLED` lus depuis l'environnement, **jamais** commités.
- `npm test -- --coverage` → Vitest + `coverage/lcov.info`.

### Frontend (`/frontend`)
- `npm run build` → `dist/` statique (servi par nginx).
- Appelle le backend sur le **préfixe relatif `/api`** (`/api/ai/ask`, `/api/logs`…). En dev,
  `vite.config.ts` proxifie `/api` → `http://localhost:3000` (réécriture qui retire `/api`).
- `npm test -- --coverage` → Vitest + `coverage/lcov.info`.

### Règles imposées par l'usine Toyota (vérifiées dans leur repo `Haingue/nuitdelinfo2026`)
- **Inscription** : équipe **« da builders »**, organisation SonarCloud **`achour2003`**. Le fichier
  d'appel **`.github/workflows/appeler-tps-challenge.yml`** est la copie exacte du bloc généré par leur
  bot : **ne jamais le modifier** (son SHA-256 est contrôlé à chaque run → disqualification sinon).
  Il lit le secret `SONAR_TOKEN` ; la variable `SONAR_ORG=achour2003` sert à notre propre CI.
  Leaderboard : https://haingue.github.io/nuitdelinfo2026/
- Chaque dossier avec un `package.json` **et un script `test`** est détecté et testé : `npm ci` puis
  Vitest avec couverture LCOV → **`package-lock.json` commité obligatoire** et `@vitest/coverage-v8`
  **à la même version que `vitest`** dans les `devDependencies`.
- Scan SonarCloud imposé (clé `achour2003_nuitdelinfo2026`, `sonar.sources=.`) — **aucune exclusion
  à ajouter**, donc pas de `sonar-project.properties`.
- Audit des dépendances (Trivy) : 0 vulnérabilité critique/haute = 5 pts → Dependabot + `npm audit`.
- Heijunka = entropie de la répartition **horaire** des commits (date d'auteur) : un commit toutes les
  heures vaut mieux qu'un gros lot. Pente = progression entre le premier et le dernier scan.

### Shared (`/shared`)
- Types TS importés par les deux projets ; copié dans les deux images Docker (contexte = racine du repo).

---

## 6. Architecture de déploiement (VPS)

```
                      Internet (80/443)
                             │
                     ┌───────▼────────┐  TLS auto (Let's Encrypt)
                     │     Caddy      │  $DOMAIN  et  grafana.$DOMAIN
                     └──┬─────────┬───┘
            /api/* (strip)│         │ /*
                 ┌────────▼──┐  ┌───▼────────┐
                 │  backend  │  │  frontend  │ nginx + dist/
                 │  Fastify  │  └────────────┘
                 │  SQLite ◄─┼── volume backend-data (sauvegardé chaque nuit)
                 └─────┬─────┘
          stdout JSON  │  /metrics
        ┌──────────────┼──────────────────────────────────┐
        │  promtail ──► Loki ◄── Grafana ──► Prometheus ◄─┤ node-exporter · cAdvisor · blackbox
        │                          │             │        │
        │                          └── alertes ──► Alertmanager ──► Discord (Andon)
        └─────────────────────────── réseau interne docker ┘
```

| Brique | Outil | Rôle |
|---|---|---|
| Infra du repo GitHub | **Terraform** (`infra/terraform/github`) | labels, milestones, paramètres de merge, protection de `main` — en code, versionné |
| Provisioning du VPS | **Ansible** (`infra/ansible`) | Docker, pare-feu UFW, fail2ban, mises à jour auto, utilisateur `deploy`, SSH durci, cron de backup |
| Conteneurs | **Docker** + **Compose** (`infra/docker`, `infra/docker-compose.yml`) | images multi-stage, non-root, healthchecks |
| Reverse proxy | **Caddy** | HTTPS automatique, en-têtes de sécurité, `/metrics` jamais exposé |
| Registre | **GHCR** | images taguées par SHA de commit (traçabilité, rollback) |
| CI/CD | **GitHub Actions** | `ci`, `pr-policy`, `security`, `infra`, `cd` |
| Métriques | **Prometheus** + node-exporter + cAdvisor + blackbox | santé hôte, conteneurs, disponibilité HTTPS, métriques backend |
| Logs | **Loki** + **Promtail** | tous les logs conteneurs, rétention 7 jours, filtrables par `component`/`level` |
| Visualisation | **Grafana** (provisionné) | dashboards « Café — erreurs » et « Santé de la plateforme » |
| Alerting | **Alertmanager** → Discord | Andon production |
| Sécurité | gitleaks, Trivy, CodeQL, Dependabot, dependency-review | secrets, CVE images/deps, analyse statique |

### Cible de déploiement — ⚠️ décision en cours
Le VPS disponible fait partie du **cluster k3s de production SoftPaw** (même cluster que
84.46.249.140 : bases de données, Kafka, jeu). Règles non négociables :
- **ne rien redémarrer ni supprimer** sur le cluster sans l'accord d'Achour ;
- **limites CPU/RAM sur tout ce qu'on installe** (namespace dédié + `ResourceQuota` + `LimitRange`) ;
- **vérifier que https://softpaw.online répond toujours** après chaque changement ;
- `kubectl` s'utilise depuis le premier VPS avec `KUBECONFIG=/etc/rancher/k3s/k3s.yaml`.

Conséquence : la stack Compose + Caddy (ports 80/443) et le playbook Ansible ci-dessus **ne
s'appliquent pas** à ce VPS (conflit avec Traefik/k3s, UFW, Docker). Ils restent valables pour un
VPS vierge dédié. Sur k3s, la cible est : namespace `museum` avec quotas, Deployments + Services,
Ingress Traefik existant (TLS), PVC pour SQLite, et une observabilité légère (Loki/Promtail/Grafana
limités) ou celle du cluster si elle existe — à concevoir après un état des lieux **en lecture seule**.

**→ Fait (2026-12-04) : état des lieux et manifests dans [`infra/k8s/`](../infra/k8s/README.md).**
Cluster : ingress-nginx + cert-manager (`letsencrypt-prod`) + `local-path`, API 6443 fermée.
URL cible : **https://museum.84-46-249-140.sslip.io** (`/api/*` → backend). Namespace `museum` en
Pod Security *restricted*, quota CPU/RAM, NetworkPolicy deny-by-default. CD via SSH à commande
forcée (`museum-deploy`) + ServiceAccount limité au namespace — sans ouvrir l'API ni donner root à la CI.

### Lien avec le défi « Un café, deux sucres »
Le défi est porté par Abdelhamid (`/admin/logs` dans l'app). L'infra le **renforce** :
toutes les erreurs (frontend, backend, DB, API IA, **mais aussi nginx, Caddy, conteneurs qui crashent**)
arrivent dans Loki et sont consultables dans le dashboard Grafana **« Café — erreurs des derniers jours »**
(date/heure, composant, message, contexte). Démo : déclencher une erreur → la retrouver en < 1 min.

---

## 7. Environnements & secrets

| Où | Nom | Rôle |
|---|---|---|
| Secrets GitHub (repo) | `SONAR_TOKEN` | scan SonarCloud (créé par le propriétaire du repo) |
| Secrets GitHub (env `production`) | `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_SSH_KNOWN_HOSTS` | déploiement SSH |
| Secrets GitHub | `DISCORD_WEBHOOK_URL` | Andon CI/CD (optionnel) |
| Variables GitHub | `DOMAIN` | domaine public (ex. `museum.1.2.3.4.sslip.io`) |
| VPS `/opt/museum/.env` | `ANTHROPIC_API_KEY`, `GRAFANA_ADMIN_PASSWORD`, `DOMAIN`, `ACME_EMAIL`… | posé par Ansible, jamais dans git |

Pas de domaine ? Utiliser `museum.<IP>.sslip.io` : TLS Let's Encrypt fonctionne sans DNS à configurer.

---

## 8. Définition of Done DevOps (au-delà du défi E)

- [ ] `main` protégé : PR + 1 revue + `ci-ok` + `pr-policy` + Quality Gate Sonar, historique linéaire.
- [ ] Toute issue mergée se ferme automatiquement (`Closes #N`).
- [ ] App publique en HTTPS sur le VPS ; `GET https://$DOMAIN/api/health` = 200.
- [ ] Déploiement automatique sur push `main`, rollback auto vérifié une fois.
- [ ] Grafana accessible (`grafana.$DOMAIN`), dashboards « Café » et « Santé » remplis.
- [ ] Une alerte de test reçue sur Discord.
- [ ] Sauvegarde SQLite nocturne présente dans `/opt/museum/backups`.
- [ ] Aucun secret dans git (gitleaks vert), aucune CVE critique dans les images (Trivy vert).
- [ ] `infra/scripts/kaizen-stats.sh` montre ≥ 20 commits et une cadence régulière.

---

## 9. Commandes utiles

```bash
# Stats Kaizen (commits par heure / par auteur, conformité Conventional Commits)
infra/scripts/kaizen-stats.sh

# Appliquer la config GitHub (labels, milestones, protection de main)
cd infra/terraform/github && export GITHUB_TOKEN=$(gh auth token) && terraform init && terraform apply

# Provisionner le VPS (une fois)
cd infra/ansible && cp inventory.example.ini inventory.ini && cp group_vars/vps.example.yml group_vars/vps.yml
ansible-playbook -i inventory.ini site.yml

# Lancer toute la stack en local
cp infra/.env.example infra/.env && docker compose -f infra/docker-compose.yml --profile backend --profile frontend up -d --build
```
