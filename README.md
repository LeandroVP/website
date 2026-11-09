# website

Personal website built from scratch as a learning project: a portfolio and a CV generator, with the whole stack
(front end, back end, database, proxy, CI/CD and backups) set up by us, using open source tools at a cost of ~€0.

## Planned stack

| Layer | Technology |
|---|---|
| Front end | Angular (standalone, signals, zoneless) |
| Back end | Node + TypeScript with Fastify (contract in `docs/openapi.yaml`) |
| Database | PostgreSQL |
| Proxy / HTTPS | Caddy (automatic Let's Encrypt) |
| Deployment | Docker Compose on an Oracle Cloud Always Free VM (ARM) |
| Domain | `<name>.is-a.dev` (free subdomain) |
| CI/CD | GitHub Actions + GHCR |

## Features

- Public portfolio.
- PDF CV generator from data and images supplied by the user.

## Structure

```
website/
├─ docs/        # plan, OpenAPI, decisions
├─ frontend/    # Angular
├─ backend/     # API
└─ infra/       # docker-compose, Caddyfile, deployment scripts
```

## Status

Early stage. All steps, open decisions and risks are in [docs/PLAN.md](docs/PLAN.md).
