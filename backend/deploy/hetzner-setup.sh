#!/usr/bin/env bash
# One-shot setup for the Copilote backbone on a fresh Hetzner CAX21 (Ubuntu 24.04).
# Installs Ollama + Node, pulls the models, runs the backend as a service.
# Ollama stays on localhost; only the backend is exposed. Sovereign, no cloud LLM.
#
# Usage (as root on the server):
#   REPO_URL=https://github.com/<you>/<repo>.git bash hetzner-setup.sh
set -euo pipefail

REPO_URL="${REPO_URL:?set REPO_URL to your git repo}"
MODEL_PRIMARY="${MODEL_PRIMARY:-qwen2.5:1.5b}"
MODEL_COMPARE="${MODEL_COMPARE:-llama3.2:3b}"
APP_DIR=/opt/museum

echo ">> system deps"
apt-get update -y
apt-get install -y curl git

echo ">> Node 22"
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs

echo ">> Ollama (binds to localhost by default — not exposed publicly)"
curl -fsSL https://ollama.com/install.sh | sh
systemctl enable --now ollama
sleep 3
ollama pull "$MODEL_PRIMARY"
ollama pull "$MODEL_COMPARE" || echo "compare model skipped (RAM?)"

echo ">> app"
rm -rf "$APP_DIR" && git clone "$REPO_URL" "$APP_DIR"
cd "$APP_DIR/backend"
npm ci || npm install
cat > .env <<ENV
OLLAMA_URL=http://127.0.0.1:11434
OLLAMA_MODEL=$MODEL_PRIMARY
PORT=3001
ENV

echo ">> backend service"
cat > /etc/systemd/system/museum-backend.service <<UNIT
[Unit]
Description=Museum of Time copilot backend
After=network.target ollama.service
[Service]
WorkingDirectory=$APP_DIR/backend
ExecStart=/usr/bin/npx tsx src/server.ts
EnvironmentFile=$APP_DIR/backend/.env
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now museum-backend

echo ">> done. Backend on :3001. Open it in the Hetzner firewall (or front with Caddy for TLS)."
echo ">> test:  curl -s localhost:3001/health"
