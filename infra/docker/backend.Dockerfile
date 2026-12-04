# syntax=docker/dockerfile:1.7
# Backend Fastify — contexte de build = racine du repo (pour /shared).
# Contrat : docs/devops.md §5 (PORT, /health, logs JSON stdout, DB_PATH).

FROM node:22-alpine AS deps
WORKDIR /app/backend
COPY backend/package*.json ./
# Lockfile obligatoire (versions figées) ; pas de scripts d'installation des dépendances.
RUN npm ci --ignore-scripts --no-audit --no-fund

FROM node:22-alpine AS build
WORKDIR /app
COPY shared ./shared
COPY --from=deps /app/backend/node_modules ./backend/node_modules
COPY backend ./backend
WORKDIR /app/backend
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS runtime
ENV NODE_ENV=production PORT=3000 DB_PATH=/app/data/museum.db
WORKDIR /app/backend
# npm/npx ne servent pas à l'exécution et embarquent leurs propres dépendances vulnérables
# (cross-spawn, CVE critique bloquée par Trivy) : on les retire de l'image finale.
RUN apk add --no-cache tini && mkdir -p /app/data && chown -R node:node /app \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
           /usr/local/lib/node_modules/corepack /usr/local/bin/corepack
COPY --from=build --chown=node:node /app/shared /app/shared
COPY --from=build --chown=node:node /app/backend/package*.json ./
COPY --from=build --chown=node:node /app/backend/node_modules ./node_modules
COPY --from=build --chown=node:node /app/backend/dist ./dist
USER node
EXPOSE 3000
VOLUME ["/app/data"]
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
# Même commande que `npm start`, sans npm : une seule ligne de log JSON par événement.
CMD ["node", "--enable-source-maps", "dist/server.js"]
