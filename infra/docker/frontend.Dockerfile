# syntax=docker/dockerfile:1.7
# Frontend Vite (React + Babylon) → fichiers statiques servis par nginx non-root.

FROM node:22-alpine AS build
WORKDIR /app
COPY shared ./shared
COPY frontend/package*.json ./frontend/
WORKDIR /app/frontend
# Lockfile obligatoire (versions figées) ; pas de scripts d'installation des dépendances.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY frontend ./
# En prod, le navigateur appelle le backend via le préfixe relatif /api (Ingress : /api/* → backend).
ARG VITE_API_BASE=/api
ENV VITE_API_BASE=${VITE_API_BASE}
RUN npm run build

# Branche mainline maintenue + correctifs de sécurité Alpine appliqués au build (Trivy bloque les CRITICAL).
FROM nginxinc/nginx-unprivileged:1.31-alpine AS runtime
USER root
RUN apk upgrade --no-cache
USER 101
COPY infra/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
