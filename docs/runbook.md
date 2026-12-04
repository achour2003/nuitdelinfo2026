# runbook.md — « Ça a planté hier » : guide de l'admin

Pour l'admin qui arrive avec son café. Objectif : **savoir ce qui s'est passé en moins de 5 minutes**.

## 1. Les 3 endroits où regarder (dans cet ordre)

| # | Où | Pour quoi |
|---|---|---|
| 1 | `https://$DOMAIN/admin/logs` → **Chronoscope** (demande l'`ADMIN_TOKEN`) | erreurs applicatives (front, back, DB, IA) regroupées en incidents, avec cause probable et personne à prévenir ; filtres période / composant / niveau |
| 2 | Grafana `https://grafana.$DOMAIN` → dashboard **« Café — erreurs des derniers jours »** | toutes les erreurs, y compris conteneurs, Caddy, nginx ; histogramme par composant |
| 3 | Grafana → dashboard **« Santé de la plateforme »** | le site était-il en ligne ? CPU, RAM, disque, redémarrages de conteneurs |

## 2. Retrouver « l'erreur d'hier » en 4 étapes

**Dans Chronoscope (le plus rapide)** : période `7d` → le pic de la **frise** montre *quand* ; le tableau
de santé montre *quel composant* ; l'incident en tête de liste donne la **cause probable**, l'**action** et
**qui prévenir**. `c` copie un ticket Markdown prêt à coller dans une issue, `t` rejoue ce que le joueur a fait
juste avant. `r` le marque résolu une fois corrigé (il se rouvre tout seul s'il revient : « régression »).

**Dans Grafana** (tout, y compris conteneurs, Caddy, nginx) :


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

## 6. Démo jury du défi D (2 minutes)

**En local**, préparer une histoire réaliste (une semaine de logs, une panne « hier », une régression,
des tricheurs) :
```bash
cd backend
DB_PATH=./demo.db npm run demo:seed          # vide puis remplit demo.db : jamais sur la base de prod
DB_PATH=./demo.db ENABLE_DEBUG_ROUTES=true npm run dev
cd ../frontend && npm run dev                # le jeu sur http://localhost:5173
```
Ouvrir `http://localhost:5173/admin/logs` (→ Chronoscope), puis, devant le jury :

1. **« Ça a planté hier »** : la frise montre le pic, l'incident `ChunkLoadError` est marqué *regression*.
   On l'ouvre : cause probable (vieux build après un déploiement), action, responsable (Achour), stack,
   occurrences. `c` → ticket prêt à coller.
2. **Une erreur en direct, à chaque niveau.** Chacune arrive dans la seconde avec un toast cliquable
   (« New incident » si la panne est inédite, « Regression » si elle revient) :
   - **frontend** : dans l'onglet du jeu, console du navigateur →
     `setTimeout(() => { throw new Error('Démo jury : erreur front') })`. (Une exception tapée
     directement dans la console n'atteint pas `window.onerror` ; dans un `setTimeout`, si.)
     Elle arrive sous `frontend.runtime`, avec l'URL et la ligne.
   - **route, base de données, API IA** :
     ```bash
     curl "localhost:3000/debug/error?kind=handler"  # crash de route → backend.http
     curl "localhost:3000/debug/error?kind=db"       # SQL : table manquante → backend.db
     curl "localhost:3000/debug/error?kind=ai"       # API IA qui ne répond pas → backend.ai ; le joueur garde une réponse scriptée
     ```
3. **La retrouver par composant** : clic sur `frontend.runtime` (ou `backend.db`) dans le tableau de santé,
   vue **Log** (`2`) avec niveau et recherche (`/`), puis clic sur la session → tout ce que ce joueur a vécu,
   front et back reliés par `requestId`.
4. **La même erreur dans Grafana** : chaque entrée est aussi écrite en JSON sur stdout, donc dans Loki.
   Dashboard **« Café — erreurs des derniers jours »**, ou Explore → Loki :
   ```logql
   {project="museum"} | json | component="frontend:runtime"
   ```
   (sur stdout, `backend.db` devient `db` et `frontend.runtime` devient `frontend:runtime`).
5. **Tricheurs** : vue **Players** (`3`), filtre *Blocked* → les coups refusés par l'arbitre et pourquoi.

`?` affiche tous les raccourcis.

**En production** : `https://museum.84-46-249-140.sslip.io/admin/logs` ouvre la console, qui demande
l'`ADMIN_TOKEN` (Secret k8s `museum-backend`, clé `admin-token` : demander à Achour, jamais dans git).
`ENABLE_DEBUG_ROUTES` reste à `false` : l'erreur en direct se montre côté front (point 2), et les
incidents réels sont déjà là.
