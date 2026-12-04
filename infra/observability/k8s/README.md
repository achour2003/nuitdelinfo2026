# Observabilité sur k3s (namespace `museum`)

Même stack que la version Compose (`infra/docker-compose.yml`), adaptée au cluster partagé :
mêmes labels (`project`, `component`, `level`), même dashboard **« Café — erreurs des derniers jours »**.

| Brique | Rôle | Requêtes → limites | Stockage |
|---|---|---|---|
| **Alloy** v1.9.2 | lit les logs des pods de `museum` via l'API Kubernetes → Loki | 25m/48Mi → 150m/192Mi | — |
| **Loki** 3.2.1 | logs, rétention 7 jours | 50m/96Mi → 300m/320Mi | PVC 2Gi |
| **Prometheus** v2.55.1 | métriques du backend (`/metrics`) et de la stack, 7 j / 1,5 Go | 50m/96Mi → 300m/384Mi | PVC 2Gi |
| **Grafana** 11.3.0 | dashboards provisionnés depuis le repo, HTTPS | 25m/64Mi → 200m/256Mi | — (sans état) |
| **Total** | | **150m/304Mi → 950m/1152Mi** | 4Gi |

Avec l'app (backend + 2 frontends) et le surplus d'un rollout, on reste sous le quota `museum-budget`
(3 CPU / 3Gi en limites, 1 CPU / 1,5Gi en requêtes).

## Pourquoi Alloy et pas Promtail
Le namespace applique Pod Security **`restricted`** : pas de `hostPath`, donc pas de lecture de
`/var/log/pods`. Alloy lit les logs **via l'API** (`pods/log`) avec un Role limité à `museum` :
il ne peut **pas** voir les voisins du cluster (`kubectl auth can-i list pods -n softpaw --as=system:serviceaccount:museum:alloy` → `no`).

## Où lancer `kubectl`
**Sur le VPS de contrôle**, pas sur ton PC : le port de l'API k3s (6443) est fermé par le pare-feu.
```bash
ssh root@84.46.249.140
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
```
Depuis ton PC, un `kubectl` sans kubeconfig tente `localhost:8080` → « connection refused ».

## Déployer / mettre à jour
```bash
# 1. Une seule fois : identifiants admin de Grafana (jamais dans git)
kubectl -n museum create secret generic grafana-admin \
  --from-literal=admin-user=admin \
  --from-literal=admin-password="$(openssl rand -base64 24 | tr -d '/+=' | head -c 24)"

# 2. Appliquer (depuis la racine du repo)
kubectl apply -k infra/observability
for d in loki prometheus alloy grafana; do kubectl -n museum rollout status deploy/$d; done

# 3. Toujours vérifier les voisins après un changement
curl -s -o /dev/null -w '%{http_code}\n' https://softpaw.online
```
Une config modifiée (fichier du repo) change le hash du ConfigMap → le pod concerné redémarre seul.

## Accès
- Grafana : **https://grafana.museum.84-46-249-140.sslip.io** (certificat Let's Encrypt)
- Mot de passe admin (utilisateur `admin`), depuis ton PC :
  ```bash
  ssh root@84.46.249.140 "KUBECONFIG=/etc/rancher/k3s/k3s.yaml kubectl -n museum get secret grafana-admin -o jsonpath='{.data.admin-password}' | base64 -d; echo"
  ```
- Requête Loki du runbook (Explore → Loki) : `{project="museum"} | json | level=~"error|fatal"`

## Vérifier que tout remonte
```bash
kubectl -n museum exec deploy/prometheus -- wget -qO- http://loki:3100/loki/api/v1/label/component/values
kubectl -n museum exec deploy/prometheus -- wget -qO- 'http://localhost:9090/api/v1/targets?state=active'
```
`backend` est `down` tant que l'app n'est pas déployée : c'est normal.

## Pas déployé ici (budget)
Alertmanager, node-exporter, cAdvisor, blackbox : ils existent dans la version Compose. Sur le cluster,
les métriques nœud/conteneurs relèvent de l'admin du cluster, pas du namespace `museum`.
