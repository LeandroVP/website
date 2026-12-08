# website — Infrastructure and architecture plan

Personal website (portfolio), built from scratch with open source tools and a cost of ~€0.

> Last reviewed: 2026-12-08. Data about third-party free tiers (limits, policies, versions) changes quickly: **check the
> official source before running each step**. ⚠️ marks anything that is not confirmed.

---

## 0. Decisions made

| Topic | Decision |
|---|---|
| Hosting | **GitHub Pages** for the front end (static files). Decided 2026-12-06, because the free Oracle ARM VM could not be created ("Out of capacity") |
| Address | **<https://leandrovp.github.io/website/>**. A custom domain is optional, not needed |
| Front end | **Angular** as an **SPA** (no SSR), standalone, signals, zoneless |
| Languages | English and German, JSON files, switching without reload. One address for both (decided 2026-12-08) |
| Back end | **ASP.NET Core (.NET 10, C#)** with minimal APIs. Kept in the repo; not deployed and not used by the page yet |
| DB | **PostgreSQL**, when a feature needs it |
| Local, production-like run | **Docker Compose** with **Caddy** |
| CI/CD | **GitHub Actions**; images to GHCR |

## 1. Architecture

What is published today:

```
Visitor ─► GitHub Pages (HTTPS) ─► static Angular app
            /website/ → index.html        anything else → 404.html (redirects to /website/)
```

What runs locally with `docker compose` (and what a server would run later):

```
Browser ─► Caddy (HTTPS) ─┬─ /       → static Angular app
                          └─ /api/*  → Back end (ASP.NET Core) ─► PostgreSQL (when needed)
```

When the page starts to need the back end, it has to be hosted somewhere (see Phase 7). If that is not the same origin
as the page, the API will need CORS.

## 2. Next steps

1. Check the live site on a real phone, check the preview card, and share the link (LinkedIn, CV, GitHub profile).
2. Choose the first feature that needs the back end, and where to host it.
3. Add what that feature needs (database, migrations, backups).

## 3. Phases

### Phase 0 · Local setup — done
- [x] Monorepo: `/frontend`, `/backend`, `/infra`, `/docs`.
- [x] Tools installed (2026-11-09): Git, Docker Desktop, Node 26 LTS and npm, Angular CLI 22.
- [x] SSH key generated (`~/.ssh/id_ed25519`); the private key never leaves the machine.
- [x] GitHub repo <https://github.com/LeandroVP/website> (public, `main` protected).

### Phase 1 · Front end — done
- [x] One-page portfolio: experience, projects, about, contact, portrait.
- [x] English and German, light and dark mode.
- [x] Image check (no photo metadata, no huge files) in CI and as a pre-commit hook.
- [ ] Contact form (needs the back end).

### Phase 2 · Publish on GitHub Pages
- [x] `npm run build:pages` (base path `/website/`) and a `404.html` that redirects to the start page.
- [x] Workflow `.github/workflows/pages.yml`: deploys when the front end changes on `main`.
- [x] Favicon, social preview card, and `canonical` / Open Graph tags (English).
- [x] Repository setting: Pages → Source → **GitHub Actions**.
- [x] First deployment (2026-12-08), checked in a browser at desktop and phone width.
- [x] Site address set in the repository's "Website" field.
- [ ] Check on a real phone, and check the preview card by pasting the link somewhere.

### Phase 3 · CI — done
- [x] `.github/workflows/ci.yml`: OpenAPI lint, actionlint, back-end build/test, front-end test/build, multi-arch
      (amd64 + arm64) images for `web` and `backend`, pushed to GHCR only from `main`. Jobs are skipped when their part
      of the repo did not change.

### Phase 4 · Docker and Caddy (local) — done
- [x] `infra/docker-compose.yml`, `Caddyfile` (SPA fallback, security headers), local HTTPS with
      `SITE_ADDRESS=localhost`. Do not use `:80`: Caddy would then not listen on 443.
- [x] `infra/web.Dockerfile` and `infra/backend.Dockerfile` (the back end runs as an unprivileged user, with a
      healthcheck and no published port).

### Phase 5 · Back end
- [x] OpenAPI contract in [openapi.yaml](openapi.yaml) and `GET /api/health`, with tests.
- [ ] First real endpoint (to be decided).
- [ ] Generate the TypeScript client for Angular.

### Phase 6 · PostgreSQL (when a feature needs it)
- [ ] Add it back to `docker-compose.yml` (it was tested once, then removed because nothing used it): volume,
      healthcheck, no published port, password from `infra/.env`.
- [ ] Migrations, scheduled backups and a **tested restore**.

### Phase 7 · Hosting the back end (when the page needs it)
Options, free tiers to be verified ⚠️:
- Google Cloud Run (runs the existing image; sleeps when idle).
- Render or Koyeb (Docker; sleep when idle).
- Azure App Service, free tier.
- Oracle Cloud VM (below): the whole Compose stack on one server.

### Optional · Own server on Oracle Cloud (on hold)
- [x] Account created (2026-12-06), home region **Zurich** (cannot be changed), MFA on, **€1 budget alert**.
- [ ] Create a `VM.Standard.A1.Flex` VM (2 OCPU / 12 GB, Ubuntu arm64). Failed with **"Out of capacity"**; retry later.
      The form allows far larger sizes than the free allowance: check the "Always Free-eligible" label.
- [ ] Open ports 80/443 in the security list; harden (SSH keys only, `ufw`, `fail2ban`, automatic updates). Oracle
      images also have their own `iptables` rules.
- [ ] Install Docker; deploy with `docker compose pull && docker compose up -d` from CI.
- [ ] Mind idle reclamation of unused free VMs ⚠️.

### Optional · Custom domain
A nicer address than `github.io`. Either a free subdomain such as [is-a.dev](https://docs.is-a.dev/) (requested with a
pull request) or a paid domain. After it: change the addresses in `frontend/src/index.html`, change `--base-href` to `/`
in `build:pages` (and the path in `404.html`), and set the domain in the Pages settings.

## 4. Risks

| Risk | Mitigation |
|---|---|
| GitHub Pages limits or changes | The build is plain static files: any static host can serve them. Docker/Caddy setup kept |
| Search engines or link previews not running JavaScript | English tags are in `index.html`; the page text itself (and German) would need prerendering |
| Free tiers for the back end change | Docker image runs anywhere |
| Private data in published files | Image check in CI and pre-commit; tests against email/phone on the page |

## 5. Open decisions
- First feature that needs the back end, and where to host it.
- Whether to add prerendering.
- Whether to get a custom domain.

## 6. Sources
- GitHub Pages: <https://docs.github.com/en/pages>
- Oracle Always Free: <https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm>
- is-a.dev: <https://docs.is-a.dev/faq/>
