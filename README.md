# website

Web personal construida de cero como proyecto de aprendizaje: portfolio y generador de CVs, con el stack completo
(front, back, base de datos, proxy, CI/CD y backups) montado por nosotros, con herramientas open source y coste ~0 €.

## Stack previsto

| Capa | Tecnología |
|---|---|
| Frontend | Angular (standalone, signals, zoneless) |
| Backend | Por decidir tras definir el contrato OpenAPI |
| Base de datos | PostgreSQL |
| Proxy / HTTPS | Caddy (Let's Encrypt automático) |
| Despliegue | Docker Compose en una VM de Oracle Cloud Always Free (ARM) |
| Dominio | `<nombre>.is-a.dev` (subdominio gratuito) |
| CI/CD | GitHub Actions + GHCR |

## Funcionalidades

- Portfolio público.
- Generador de CVs en PDF a partir de datos e imágenes aportados por el usuario.

## Estructura prevista

```
website/
├─ docs/        # plan, OpenAPI, decisiones
├─ frontend/    # Angular
├─ backend/     # API
└─ infra/       # docker-compose, Caddyfile, scripts de despliegue
```

## Estado

Fase de planificación. Todos los pasos, decisiones abiertas y riesgos están en [docs/PLAN.md](docs/PLAN.md).
