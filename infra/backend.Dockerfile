# Back-end image (Node + TypeScript + Fastify).
# Build context: the repo root (see infra/docker-compose.yml).
#
# Layout inside the image mirrors the repo, because the back end loads ../../docs/openapi.yaml
# relative to dist/:  /app/backend/dist  and  /app/docs/openapi.yaml

# --- Stage 1: compile TypeScript ---
# Runs on the builder's own architecture: the output is plain JavaScript, identical for amd64 and arm64.
# (The production dependencies in stage 2 are installed for the target architecture.)
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build

# --- Stage 2: production dependencies only ---
FROM node:26-alpine AS deps
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

# --- Stage 3: runtime ---
FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app/backend
COPY --from=deps /app/backend/node_modules ./node_modules
COPY --from=build /app/backend/dist ./dist
COPY backend/package.json ./
COPY docs/openapi.yaml /app/docs/openapi.yaml

# Unprivileged user (the official image ships one called "node").
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "dist/main.js"]
