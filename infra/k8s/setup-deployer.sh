#!/usr/bin/env bash
# Installation UNIQUE de l'accès CD — à lancer en root sur 84.46.249.140, APRÈS accord d'Achour,
# une fois `kubectl apply -k infra/k8s` fait. Usage : setup-deployer.sh "<clé publique ssh du CD>"
# Ne modifie ni UFW, ni sshd_config, ni aucun autre namespace.
set -euo pipefail
PUBKEY=${1:?clé publique requise}
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
U=museum-deploy

id "$U" >/dev/null 2>&1 || useradd --create-home --shell /bin/bash "$U"
install -o "$U" -g "$U" -m 700 -d "/home/$U/.kube" "/home/$U/.ssh"

# kubeconfig du ServiceAccount (namespace museum uniquement), API en local (6443 reste fermé).
token=$(kubectl -n museum get secret museum-deployer-token -o jsonpath='{.data.token}' | base64 -d)
ca=$(kubectl -n museum get secret museum-deployer-token -o jsonpath='{.data.ca\.crt}')
cat > "/home/$U/.kube/museum-deployer.yaml" <<KUBE
apiVersion: v1
kind: Config
clusters: [{ name: k3s, cluster: { server: "https://127.0.0.1:6443", certificate-authority-data: "$ca" } }]
users: [{ name: museum-deployer, user: { token: "$token" } }]
contexts: [{ name: museum, context: { cluster: k3s, user: museum-deployer, namespace: museum } }]
current-context: museum
KUBE
chown "$U:$U" "/home/$U/.kube/museum-deployer.yaml"; chmod 600 "/home/$U/.kube/museum-deployer.yaml"

install -m 755 "$(dirname "$0")/museum-deploy" /usr/local/bin/museum-deploy
echo "command=\"/usr/local/bin/museum-deploy\",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty $PUBKEY" \
  > "/home/$U/.ssh/authorized_keys"
chown "$U:$U" "/home/$U/.ssh/authorized_keys"; chmod 600 "/home/$U/.ssh/authorized_keys"

sudo -u "$U" KUBECONFIG="/home/$U/.kube/museum-deployer.yaml" kubectl auth can-i patch deployments -n museum
sudo -u "$U" KUBECONFIG="/home/$U/.kube/museum-deployer.yaml" kubectl auth can-i get pods -n softpaw || echo "→ aucun accès hors museum (attendu)"
echo "OK — secret GitHub VPS_SSH_KNOWN_HOSTS : $(ssh-keyscan -t ed25519 84.46.249.140 2>/dev/null)"
