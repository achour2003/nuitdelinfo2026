# runbook.md — « Ça a planté hier » : guide de l'admin

Pour l'admin qui arrive avec son café. Objectif : **savoir ce qui s'est passé en moins de 5 minutes**.

## 1. Les 3 endroits où regarder (dans cet ordre)

| # | Où | Pour quoi |
|---|---|---|
| 1 | `https://$DOMAIN/admin/logs` | erreurs applicatives (front, back, DB, IA), filtrables par jour / composant / niveau |
| 2 | Grafana `https://grafana.$DOMAIN` → dashboard **« Café — erreurs des derniers jours »** | toutes les erreurs, y compris conteneurs, Caddy, nginx ; histogramme par composant |
| 3 | Grafana → dashboard **« Santé de la plateforme »** | le site était-il en ligne ? CPU, RAM, disque, redémarrages de conteneurs |

## 2. Retrouver « l'erreur d'hier » en 4 étapes

1. Grafana → **Café — erreurs** → plage de temps `Yesterday` (ou `Last 2 days`).
2. Regarder le panneau **« Erreurs par composant »** : le pic indique **quand** et **quel composant**.
3. Cliquer sur le pic → le tableau **« Dernières erreurs »** montre date/heure, composant, message.
4. Déplier une ligne → `context` (route, requête SQL, ère, id de requête). Copier la ligne dans une issue
   (template **Bug**) et l'assigner au propriétaire du composant :

| Composant (`component`) | Propriétaire |
|---|---|
| `ai`, `copilote` | Oussama |
| `db`, `logs`, `http`, `progress`, `score` | Abdelhamid |
| `frontend:*`, `3d`, `casse-site`, `mascotte` | Amine |
| `caddy`, `nginx`, conteneurs, VPS, CI/CD | Achour |

Requête Loki équivalente (Grafana → Explore → Loki) :
```logql
{project="museum"} | json | level=~"error|fatal" | line_format "{{.time}} [{{.component}}] {{.msg}}"
```

## 3. Incidents fréquents

### Le site ne répond plus
```bash
ssh deploy@$VPS_HOST
cd /opt/museum && docker compose ps            # un service en "unhealthy" ou "restarting" ?
docker compose logs --since 1h backend | tail -50
```
- Backend en boucle de redémarrage → voir les logs ; si la dernière release est en cause :
  `./scripts/deploy.sh rollback` (revient au tag précédent).
- Disque plein (`df -h`) → `docker system prune -af --filter "until=72h"`.

### L'IA ne répond plus
Normal que l'app continue : **mode dégradé** (réponses scriptées). Vérifier dans Café → composant `ai`
(quota, timeout, clé invalide). Pour couper l'IA volontairement : `AI_ENABLED=false` dans
`/opt/museum/.env` puis `docker compose up -d backend`.

### Un déploiement a échoué
Le CD fait le rollback tout seul et poste une alerte Discord. Ouvrir le run GitHub Actions `cd`
lié, corriger dans une PR `fix(...)` qui référence l'issue `andon`.

## 4. Tirer l'Andon
Si la démo est en danger ou `main` est rouge : créer une issue avec le label **`andon`**,
la poster sur Discord. Tout le monde arrête sa feature jusqu'à la résolution.

## 5. Sauvegardes
- SQLite sauvegardée chaque nuit à 03:00 dans `/opt/museum/backups/` (7 jours gardés).
- Restaurer : `./scripts/backup.sh restore /opt/museum/backups/museum-AAAAMMJJ-HHMM.db`.
