# Deploy the Copilote backbone — Hetzner CAX21 (sovereign, ~€3–4 for 2 weeks)

Self-hosted Ollama + our backend on one EU VM. The browser never downloads a
model; it calls our backend, which calls the local model. No third-party LLM.

## 1. Create the server (~3 min)
1. console.hetzner.cloud → **New project** → **Add Server**.
2. Location: **Nuremberg/Falkenstein/Helsinki** (EU). Image: **Ubuntu 24.04**.
3. Type: **CAX21** (Arm64, 4 vCPU, 8 GB) — ~€6.49/mo, billed hourly.
4. Add your **SSH key**. Create. Note the **public IP**.

## 2. Run the setup script (~5–10 min, model download)
```bash
ssh root@YOUR_IP
REPO_URL=https://github.com/<you>/<repo>.git bash <(curl -fsSL \
  https://raw.githubusercontent.com/<you>/<repo>/feat%2Fcopilote/backend/deploy/hetzner-setup.sh)
# or: scp the script up and run it
curl -s localhost:3001/health      # {"ok":true}
```

## 3. Expose the backend
- **Hetzner Firewall:** allow inbound TCP **3001** (and 22).
- Frontend over HTTPS? Browsers block http calls from an https page (mixed content).
  Put **Caddy** in front for automatic TLS (needs a domain):
  ```bash
  apt-get install -y caddy
  echo "yourdomain.tld { reverse_proxy localhost:3001 }" > /etc/caddy/Caddyfile
  systemctl restart caddy
  ```
  No domain? Serve the frontend over http too for the demo, or use the IP directly.

## 4. Wire it
- Frontend calls `https://yourdomain.tld/ai/ask` (or `http://YOUR_IP:3001/ai/ask`).
- To point a local backend at the remote model instead, set in `backend/.env`:
  `OLLAMA_URL=http://YOUR_IP:11434` (then also open 11434 — prefer keeping Ollama
  localhost-only and exposing just the backend, as the script does).

## Cost control
Billed hourly — **delete the server** when the event ends to stop charges.
CAX21 for 18 days ≈ €3.9. CAX11 (4 GB, 1.5B only) ≈ €1.9.

## Security notes
- Ollama binds to 127.0.0.1 (script default) — not reachable from the internet.
- Only the backend (RAG + guardrails) is public; it never exposes the raw model.
- Keep `.env` on the server only; never commit it.
