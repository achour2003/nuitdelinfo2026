#!/usr/bin/env bash
# Crée le backlog de la nuit sous forme d'issues GitHub (labels + milestones + assignés).
# Idempotent : une issue dont le titre existe déjà (ouverte ou fermée) n'est pas recréée.
# Prérequis : labels et milestones créés par Terraform (infra/terraform/github).
#   infra/scripts/bootstrap-issues.sh            → crée
#   DRY_RUN=1 infra/scripts/bootstrap-issues.sh  → affiche seulement
set -euo pipefail
REPO=${REPO:-achour2003/nuitdelinfo2026}
ACHOUR=achour2003 OUSSAMA=Oussama-belhout ABDEL=AbdelhamidOuazzou AMINE=AmineKerfaiAK
M0="M0 · Fondations" M1="M1 · Build parallèle" M2="M2 · Intégration" M3="M3 · Démo"

existing=$(gh issue list -R "$REPO" --state all --limit 500 --json title --jq '.[].title')

issue() { # issue "titre" "labels,csv" "milestone" "assignee" "corps"
  local title=$1 labels=$2 milestone=$3 assignee=$4 body=$5
  if grep -Fxq "$title" <<<"$existing"; then echo "= existe : $title"; return; fi
  if [ -n "${DRY_RUN:-}" ]; then echo "+ (dry) $title [$labels] → $assignee / $milestone"; return; fi
  url=$(gh issue create -R "$REPO" --title "$title" --label "$labels" --milestone "$milestone" \
        --assignee "$assignee" --body "$body")
  echo "+ ${url##*/}  $title"
}

dod() { printf '%s\n\n**Definition of Done**\n%s\n\n_Réf. : %s_\n' "$1" "$2" "$3"; }

# ═══════════════════════════ DevOps — Achour (défi E + exploitation) ═══════════════════════════
issue "chore(infra): repo settings, labels, milestones and main protection as code" \
  "defi:tps,area:devops,type:chore,prio:P0" "$M0" "$ACHOUR" "$(dod \
  "Gérer la configuration GitHub avec Terraform : branche par défaut \`main\` (renommage de \`master\`), rebase-merge only, labels, milestones, protection de \`main\`." \
  "- [ ] \`master\` renommé en \`main\`
- [ ] \`terraform apply\` sans dérive (\`infra/terraform/github\`)
- [ ] \`main\` : PR + 1 revue + \`ci-ok\` + \`pr-policy\`, historique linéaire, admins inclus" \
  "docs/devops.md §4, infra/terraform/github/README.md")"

issue "ci: CI pipeline with Vitest LCOV coverage and aggregated ci-ok gate" \
  "defi:tps,area:devops,type:chore,prio:P0" "$M0" "$ACHOUR" "$(dod \
  "Pipeline \`ci.yml\` : install → lint → typecheck → tests + couverture LCOV → build pour backend/frontend/shared, gitleaks, build Docker en PR ; job agrégé \`ci-ok\` (seul check requis)." \
  "- [ ] \`ci-ok\` vert sur une PR
- [ ] Artefacts \`coverage-*\` (lcov.info) publiés
- [ ] Andon Discord si \`main\` devient rouge" "docs/devops.md §2")"

issue "ci: pull request policy (conventional title/commits, linked issue, size)" \
  "defi:tps,area:devops,type:chore,prio:P0" "$M0" "$ACHOUR" "$(dod \
  "Poka-yoke sur les PR : titre et commits Conventional Commits, \`Closes #N\` obligatoire (fermeture auto au merge), convention de branche, labels de taille (XL bloque). Templates d'issue/PR + CODEOWNERS." \
  "- [ ] \`pr-policy\` échoue sur un titre invalide et passe sur un titre valide
- [ ] Une issue se ferme automatiquement au merge de sa PR
- [ ] Templates visibles à la création d'issue/PR" "docs/devops.md §3, CONTRIBUTING.md")"

issue "ci: security scanning (gitleaks, Trivy, CodeQL, Dependabot)" \
  "defi:tps,area:devops,area:security,type:chore,prio:P1" "$M0" "$ACHOUR" "$(dod \
  "Sécurité en continu : secrets (gitleaks), CVE deps/IaC/images (Trivy), dependency-review sur PR, CodeQL JS/TS, Dependabot." \
  "- [ ] \`security.yml\` vert sur main
- [ ] Dependabot actif (npm, actions, docker)" "docs/devops.md §6")"

issue "build(infra): Dockerfiles and compose stack for backend and frontend" \
  "area:devops,type:chore,prio:P0" "$M0" "$ACHOUR" "$(dod \
  "Images multi-stage non-root avec healthcheck (backend Fastify, frontend nginx), compose avec profils, Caddy HTTPS." \
  "- [ ] \`docker compose --profile backend --profile frontend up\` fonctionne en local dès que les projets existent
- [ ] Contrat d'exploitation documenté (docs/devops.md §5)" "infra/docker, infra/docker-compose.yml")"

issue "feat(obs): observability stack — Prometheus, Loki, Grafana, Alertmanager" \
  "defi:cafe-logs,area:observability,area:devops,type:feat,prio:P1" "$M1" "$ACHOUR" "$(dod \
  "Métriques (Prometheus, node-exporter, cAdvisor, blackbox), logs de tous les conteneurs (Loki + Promtail avec extraction level/component), dashboards Grafana « Café — erreurs » et « Santé », alertes → Discord." \
  "- [ ] Une erreur backend apparaît dans « Café » avec date, composant, message en < 1 min
- [ ] Dashboard « Santé » rempli
- [ ] Une alerte de test reçue sur Discord" "docs/devops.md §6, docs/runbook.md")"

issue "chore(infra): deploy target on the shared k3s cluster (namespace, quotas, ingress)" \
  "area:devops,type:chore,prio:P0,needs-info" "$M0" "$ACHOUR" "$(dod \
  "Le VPS fourni appartient au cluster k3s de **production** SoftPaw. Ne rien redémarrer/supprimer sans accord, limiter CPU/RAM, vérifier https://softpaw.online après chaque changement. Le playbook Ansible (infra/ansible) ne doit **pas** être lancé sur ce VPS.
1. État des lieux en lecture seule (\`kubectl get nodes,ns,ingressclass,storageclass\`, \`kubectl top nodes\`) depuis le 1er VPS.
2. Manifests k8s : namespace \`museum\`, ResourceQuota + LimitRange, Deployments backend/frontend, Services, Ingress Traefik + TLS, PVC SQLite.
3. CD : \`kubectl set image\` + \`rollout status\` + \`rollout undo\` (rollback auto)." \
  "- [ ] Namespace isolé avec quotas
- [ ] App publique en HTTPS via l'Ingress existant
- [ ] https://softpaw.online toujours OK" "docs/devops.md §6 — Cible de déploiement")"

issue "ci(cd): continuous deployment to the VPS with health check and auto-rollback" \
  "defi:tps,area:devops,type:chore,prio:P0" "$M1" "$ACHOUR" "$(dod \
  "Push sur \`main\` → images GHCR taguées SHA → Trivy → déploiement SSH → healthcheck → rollback automatique (Jidoka). Secrets VPS_* dans l'environnement \`production\`." \
  "- [ ] Un merge sur main est en ligne en < 10 min
- [ ] Rollback automatique testé une fois (image volontairement cassée)
- [ ] \`https://\$DOMAIN/api/health\` = 200" "docs/devops.md §2, infra/scripts/deploy.sh")"

issue "chore(ops): first deployment — DNS/domain, secrets and public HTTPS URL" \
  "area:devops,type:chore,prio:P0,needs-info" "$M0" "$ACHOUR" "$(dod \
  "Brancher le VPS : IP + accès SSH, domaine (ou \`museum.<IP>.sslip.io\`), clé de déploiement, secrets GitHub \`VPS_HOST\`, \`VPS_USER\`, \`VPS_SSH_KEY\`, \`VPS_SSH_KNOWN_HOSTS\`, variable \`DOMAIN\`, \`ANTHROPIC_API_KEY\` sur le VPS." \
  "- [ ] URL publique HTTPS communiquée à l'équipe
- [ ] Déploiement auto déclenché par un merge" "docs/devops.md §7")"

issue "ci(tps): add the Toyota workflow call file with the identity fingerprint" \
  "defi:tps,area:devops,type:chore,prio:P0,blocked" "$M0" "$ACHOUR" "$(dod \
  "1. S'inscrire : https://github.com/Haingue/nuitdelinfo2026/issues/new?template=inscription.yml (nom d'équipe, URL du repo, clé d'organisation SonarCloud — nécessite l'issue SonarCloud).
2. Le bot répond dans l'issue avec **notre** fichier d'appel (team-name + identity-hash + sonar-org).
3. Le copier **tel quel** dans \`.github/workflows/call-tps-challenge.yml\` — son hash SHA-256 est vérifié à chaque run, toute modification = disqualification." \
  "- [ ] Fichier présent dans \`.github/workflows/\`, identique au template
- [ ] Le run apparaît dans Actions et sur le leaderboard" "Defis_choisis.md — Développez façon TPS")"

issue "ci(tps): SonarCloud project, SONAR_TOKEN and required Quality Gate on main" \
  "defi:tps,area:devops,type:chore,prio:P0" "$M0" "$ACHOUR" "$(dod \
  "Propriétaire du repo uniquement : se connecter à sonarcloud.io avec GitHub, **Import repository**, noter la **clé d'organisation** (dans l'URL), **désactiver l'Automatic Analysis**, générer un token → secret \`SONAR_TOKEN\`, variable de repo \`SONAR_ORG\` (active le Quality Gate sur les PR dans ci.yml). Pas de \`sonar-project.properties\` : Toyota impose le paramétrage (aucune exclusion)." \
  "- [ ] Quality Gate visible et vert sur une PR
- [ ] Merge bloqué si le gate est rouge
- [ ] Couverture LCOV remontée dans Sonar" "docs/defis.md#E")"

issue "chore(ops): nightly SQLite backups with tested restore" \
  "area:devops,type:chore,prio:P2" "$M2" "$ACHOUR" "$(dod \
  "Cron 03:00 \`scripts/backup.sh\` (sqlite \`.backup\`, rotation 7 jours) + procédure de restauration." \
  "- [ ] Une sauvegarde présente dans /opt/museum/backups
- [ ] Restauration testée une fois" "docs/runbook.md §5")"

issue "docs(devops): TPS philosophy, runbook and contribution guide" \
  "defi:tps,area:devops,type:docs,prio:P1" "$M0" "$ACHOUR" "$(dod \
  "Documenter la philosophie (Jidoka, Andon, Poka-yoke, Kaizen…), la politique PR, le contrat d'exploitation, le runbook admin et les notes pour les agents (CLAUDE.md)." \
  "- [ ] docs/devops.md, docs/runbook.md, CONTRIBUTING.md à jour
- [ ] CLAUDE.md pointe vers ces docs" "docs/devops.md")"

issue "chore(tps): Kaizen tracking — commit cadence and leaderboard watch" \
  "defi:tps,area:devops,type:chore,prio:P1,kaizen" "$M3" "$ACHOUR" "$(dod \
  "Suivre la trajectoire Kaizen toute la nuit : \`infra/scripts/kaizen-stats.sh\` (commits/heure, auteurs, conformité), leaderboard Toyota toutes les 15 min, rétro de 5 min à chaque milestone." \
  "- [ ] ≥ 20 commits sur main, cadence régulière
- [ ] 1 issue \`kaizen\` par rétro" "docs/devops.md §1")"

issue "chore(demo): DevOps demo hardening — public URL, rollback drill, alert test" \
  "defi:tps,area:devops,type:chore,prio:P1" "$M3" "$ACHOUR" "$(dod \
  "Vérifications finales côté exploitation ~1 h avant la présentation." \
  "- [ ] URL publique OK en navigation privée
- [ ] Quality Gate vert, ≥ 20 commits
- [ ] Erreur déclenchée en live → retrouvée dans Café et /admin/logs en < 1 min
- [ ] Checklist docs/devops.md §8 cochée" "docs/defis.md — Global demo checklist")"

# ═══════════════════════════ Backend — Abdelhamid ═══════════════════════════
issue "feat(backend): Fastify skeleton and shared types (LogEntry, Innovation, Progress)" \
  "area:backend,type:feat,prio:P0" "$M0" "$ABDEL" "$(dod \
  "Squelette Fastify + TypeScript dans \`/backend\` et types partagés dans \`/shared\` — les autres en dépendent." \
  "- [ ] \`npm run build\`, \`npm start\`, \`npm test -- --coverage\` fonctionnent
- [ ] Types \`LogEntry\`, \`Innovation\`, \`Progress\` exportés depuis \`/shared\`" "docs/taches.md, docs/architecture.md")"

issue "feat(backend): ops contract — /health, /metrics, JSON logs, PORT and DB_PATH" \
  "area:backend,area:observability,type:feat,prio:P0" "$M0" "$ABDEL" "$(dod \
  "Ce que l'infra attend pour déployer et superviser le backend." \
  "- [ ] \`GET /health\` → 200 \`{\"status\":\"ok\"}\` (sans dépendance externe)
- [ ] \`GET /metrics\` (prom-client / fastify-metrics, histogramme \`http_request_duration_seconds\` avec \`status_code\`)
- [ ] pino JSON sur stdout, \`level\` en texte, champs \`component\` et \`msg\`
- [ ] \`PORT\` (3000) et \`DB_PATH\` lus depuis l'environnement" "docs/devops.md §5")"

issue "feat(logs): structured logger, SQLite store and /logs routes" \
  "defi:cafe-logs,area:backend,type:feat,prio:P1" "$M1" "$ABDEL" "$(dod \
  "Logger structuré + table SQLite, \`POST /logs\` (erreurs frontend) et \`GET /logs?since=&component=&level=\`." \
  "- [ ] Chaque entrée : timestamp, level, component, message, context
- [ ] Filtres since/component/level testés" "docs/defis.md#D")"

issue "feat(logs): catch and log errors at every boundary (handlers, DB, SQL, AI API)" \
  "defi:cafe-logs,area:backend,type:feat,prio:P1" "$M1" "$ABDEL" "$(dod \
  "Erreurs enregistrées à plusieurs niveaux : exécution du code, base de données / requête SQL, serveur web, API externe (IA)." \
  "- [ ] Un test par niveau d'erreur
- [ ] Message utile au diagnostic (route, requête, ère…)" "docs/defis.md#D")"

issue "feat(logs): frontend error reporter and /admin/logs view" \
  "defi:cafe-logs,area:frontend,area:backend,type:feat,prio:P1" "$M1" "$ABDEL" "$(dod \
  "\`frontend/src/lib/logger.ts\` (window.onerror + unhandledrejection + catches aux frontières → \`POST /api/logs\`) et la vue \`/admin/logs\` filtrable (derniers jours, composant, niveau). À faire avec Amine pour l'UI." \
  "- [ ] Une erreur front apparaît dans /admin/logs
- [ ] Filtres utilisables au clavier, lisibles d'un coup d'œil" "docs/defis.md#D, docs/architecture.md")"

issue "feat(backend): game progress and score APIs" \
  "defi:casse-site,area:backend,type:feat,prio:P1" "$M1" "$ABDEL" "$(dod \
  "\`GET/POST /progress\` et \`POST /score\` (casse-site) persistés en SQLite." \
  "- [ ] Routes testées
- [ ] Erreurs DB loguées" "docs/taches.md")"

issue "feat(backend): seed the innovation dataset per era" \
  "area:backend,type:feat,prio:P1" "$M1" "$ABDEL" "$(dod \
  "Jeu de données \`Innovation\` pour les 4 ères (médecine, IA, énergie, transport…), avec Oussama." \
  "- [ ] ≥ 3 innovations par ère, sources réelles" "docs/contexte.md")"

# ═══════════════════════════ IA — Oussama ═══════════════════════════
issue "feat(copilote): scripted fallbacks per era (degraded mode first)" \
  "defi:copilote,area:backend,type:feat,prio:P0" "$M0" "$OUSSAMA" "$(dod \
  "\`backend/src/ai/fallbacks.ts\` : réponses scriptées par ère/sujet, AVANT le vrai modèle." \
  "- [ ] L'app et le compagnon fonctionnent IA coupée" "docs/defis.md#A")"

issue "feat(copilote): POST /ai/ask proxy with server-side Anthropic client" \
  "defi:copilote,area:backend,type:feat,prio:P1" "$M1" "$OUSSAMA" "$(dod \
  "Route \`POST /ai/ask\` \`{context, question, era}\` → \`{answer, usedAI, calls}\` ; clé uniquement côté serveur ; repli sur fallback en cas d'erreur/timeout/IA désactivée, erreur loguée (\`component: ai\`)." \
  "- [ ] Aucune clé visible dans DevTools
- [ ] Timeout → fallback + log" "docs/defis.md#A")"

issue "feat(copilote): companion prompt — explain, flag uncertainty, guide repairs" \
  "defi:copilote,type:feat,prio:P1" "$M1" "$OUSSAMA" "$(dod \
  "Prompt court et sobre : explique les innovations, signale ses incertitudes, détecte les pannes du prototype, guide les réparations." \
  "- [ ] Incertitudes affichées dans les réponses" "docs/defis.md#A")"

issue "feat(copilote): count AI calls per user action" \
  "defi:copilote,type:feat,prio:P1" "$M1" "$OUSSAMA" "$(dod \
  "Compteur d'appels IA par action exposé pour la page « Comment marche notre copilote ? »." \
  "- [ ] Valeur affichée sur la page" "docs/defis.md#A")"

issue "docs(copilote): three jury queries including a trap query" \
  "defi:copilote,type:docs,prio:P1" "$M3" "$OUSSAMA" "$(dod \
  "Préparer 3 requêtes pour le jury dont 1 piège, gérée proprement (refus / incertitude)." \
  "- [ ] Répétées en conditions de démo" "docs/defis.md#A")"

# ═══════════════════════════ Frontend / 3D — Amine ═══════════════════════════
issue "feat(frontend): Vite + React + Babylon skeleton with one era-configurable scene" \
  "area:frontend,area:3d,type:feat,prio:P0" "$M0" "$AMINE" "$(dod \
  "Squelette Vite/React/TS + Babylon, une scène unique pilotée par \`scenes/eraConfig.ts\`. Contrat : appels API via \`/api\` (proxy Vite), \`npm run build\` → \`dist/\`, \`npm test -- --coverage\` (LCOV)." \
  "- [ ] Build + tests verts en CI
- [ ] Proxy \`/api\` → localhost:3000 en dev" "docs/architecture.md, docs/devops.md §5")"

issue "feat(mascotte): companion UI — reactions, persisted controls, accessibility" \
  "defi:mascotte,area:frontend,type:feat,prio:P1" "$M1" "$AMINE" "$(dod \
  "Visuel et ton originaux, ≥ 3 réactions situationnelles, ≥ 1 aide concrète, commandes muet/réduire/fréquence persistées." \
  "- [ ] Checklist docs/defis.md#B verte" "docs/defis.md#B")"

issue "feat(casse-site): museum breakout mini-game that earns a component" \
  "defi:casse-site,area:frontend,type:feat,prio:P1" "$M1" "$AMINE" "$(dod \
  "Casse-briques intégré : briques = technologies obsolètes, victoire = composant du prototype, score envoyé à \`/api/score\`." \
  "- [ ] Checklist docs/defis.md#C verte" "docs/defis.md#C")"

issue "feat(3d): four era rooms, time-jump transition and 2.5D fallback" \
  "area:3d,area:frontend,type:feat,prio:P1" "$M2" "$AMINE" "$(dod \
  "Les 4 ères par transformation de la même pièce, transition respectant \`prefers-reduced-motion\`, fallback 2.5D derrière un flag." \
  "- [ ] Parcours complet 2006 → 2046 jouable" "docs/architecture.md")"

issue "feat(frontend): \"How our copilot works\" page and home-page entry point" \
  "defi:copilote,area:frontend,type:feat,prio:P1" "$M2" "$AMINE" "$(dod \
  "Page : modèle utilisé, données envoyées, nombre d'appels IA par usage, limites connues ; copilote présenté sur l'accueil." \
  "- [ ] Page accessible au clavier et au lecteur d'écran" "docs/defis.md#A")"

issue "chore(frontend): accessibility pass across the app" \
  "defi:mascotte,defi:copilote,area:frontend,type:chore,prio:P1" "$M3" "$AMINE" "$(dod \
  "Passe a11y globale : Tab partout, focus visible, aria-live, reduced-motion, jeu terminable sans son." \
  "- [ ] Contrôle lecteur d'écran sur un parcours complet" "docs/architecture.md — Accessibility")"

echo "Terminé."
