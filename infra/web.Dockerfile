# Imagen web: compila el frontend Angular y lo sirve con Caddy.
# Contexto de build: la raíz del repo (ver infra/docker-compose.yml).

# --- Etapa 1: build de Angular ---
FROM node:26-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --- Etapa 2: Caddy sirviendo el resultado ---
FROM caddy:2-alpine
COPY --from=build /app/dist/frontend/browser /srv
# El Caddyfile se monta desde infra/ en docker-compose.yml; aquí queda una copia por defecto.
COPY infra/Caddyfile /etc/caddy/Caddyfile
