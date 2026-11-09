# Web image: builds the Angular front end and serves it with Caddy.
# Build context: the repo root (see infra/docker-compose.yml).

# --- Stage 1: Angular build ---
# Runs on the builder's own architecture: the output is plain static files, identical for amd64 and arm64,
# so a multi-arch build does not need to compile Angular under emulation.
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --- Stage 2: Caddy serving the result ---
FROM caddy:2-alpine
COPY --from=build /app/dist/frontend/browser /srv
# The Caddyfile is mounted from infra/ in docker-compose.yml; a default copy is kept here.
COPY infra/Caddyfile /etc/caddy/Caddyfile
