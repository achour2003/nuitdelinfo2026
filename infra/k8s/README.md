# Déploiement sur le cluster k3s partagé (SoftPaw)

Cible de production de The Museum of Time. **Cluster de production partagé** : lire les règles avant toute action.

## Règles non négociables
1. **Ne rien redémarrer ni supprimer hors du namespace `museum`** sans l'accord d'Achour.
2. **Tout est borné** : `ResourceQuota` + `LimitRange` sur le namespace, requests/limits sur chaque conteneur.
3. **Après chaque changement, vérifier que https://softpaw.online répond** (`infra/k8s/check-neighbours.sh`).
4. On ne touche ni au pare-feu (UFW), ni à ingress-nginx, ni à cert-manager : on les **utilise**.

## État des lieux (lecture seule, 2026-12-04)
| Élément | Valeur |
|---|---|
| Nœuds | `vmi3680730` 84.46.249.140 (control-plane), `vmi3680731` 37.60.243.152 (worker), k3s v1.36.5 |
| Capacité | 6 cœurs / 11 Gi par nœud ; utilisation réelle 6–13 % CPU, 24–46 % RAM |
| ⚠️ Sur-allocation | `vmi3680731` : **99 %** de la RAM déjà promise en *limits* → requests modestes chez nous |
| Ingress | **ingress-nginx** (classe `nginx`), LoadBalancer sur les deux IP, ports 80/443 |
| TLS | **cert-manager**, `ClusterIssuer letsencrypt-prod` (Ready) |
| Stockage | `local-path` (par défaut, RWO, lié à un nœud) |
| Voisins | `softpaw` (softpaw.online), `astro-clash` (astro.84-46-249-140.sslip.io) |
| API k8s (6443) | **fermée** au public (UFW) — on la garde fermée |
| Monitoring existant | metrics-server uniquement |
| Quotas existants | aucun |

## Design
```
Internet ─► ingress-nginx (80/443, TLS cert-manager)
              ├─ museum.84-46-249-140.sslip.io/api/*  ─► svc/backend:3000   (préfixe /api retiré)
              └─ museum.84-46-249-140.sslip.io/*      ─► svc/frontend:8080
namespace museum  (Pod Security "restricted", quota, NetworkPolicy deny-by-default)
  ├─ deploy/backend   1 réplique, strategy Recreate (SQLite), PVC 1 Gi local-path
  ├─ deploy/frontend  2 répliques (nginx non-root)
  └─ sa/museum-deployer  Role limité au namespace (set image / rollout / undo)
```
- **CD sans ouvrir l'API** : GitHub Actions → SSH sur 84.46.249.140 avec l'utilisateur `museum-deploy`
  dont la clé est restreinte par `command="…/museum-deploy"` (impossible d'obtenir un shell) ; le script
  utilise un kubeconfig du ServiceAccount `museum-deployer` (droits : namespace `museum` uniquement).
- **Rollback** : `kubectl rollout status` échoue → `kubectl rollout undo` (Jidoka).
- `/metrics` du backend est servi sur un **port séparé (9464)** non exposé par l'Ingress.

## Secrets (hors git, une seule fois, sur le VPS de contrôle)
```bash
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
# Token de l'API d'admin du backend (/admin/logs) — obligatoire avec NODE_ENV=production
kubectl -n museum create secret generic museum-backend \
  --from-literal=admin-token="$(openssl rand -hex 24)"
```

## Commandes (lecture seule, sûres)
```bash
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
kubectl -n museum get all,ingress,pvc,quota
kubectl -n museum logs deploy/backend --since=1h
infra/k8s/check-neighbours.sh
```
