# website — Infrastructure and architecture plan

Personal learning project: a personal website (portfolio), with the whole stack built by us
(front end, back end, DB, proxy, CI/CD, backups), using open source tools and a cost of ~€0.

> Last reviewed: 2026-11-09. Much of the data (Oracle limits, is-a.dev policies, versions) comes from
> third-party sources and changes quickly: **check the official source before running each step**.
> ⚠️ marks anything that is not confirmed.

---

## 0. Decisions made

| Topic | Decision |
|---|---|
| Hosting | **Oracle Cloud Always Free** (ARM Ampere A1 VM). Plan B: GCP e2-micro or a cheap VPS |
| Domain | **`<name>.is-a.dev`** (free subdomain via a PR on GitHub) |
| Oracle region | **US East (Ashburn), OCI identifier `us-ashburn-1`**. Must be chosen as the home region at sign-up (it cannot be changed). It is not an AWS region: `us-east-1` is AWS naming |
| Front end | **Angular** as an **SPA** (no SSR), standalone, signals, zoneless |
| Back end | **ASP.NET Core (.NET 10, C#)** with minimal APIs. Decided 2026-11-19, replacing Node + Fastify (which had been decided on 2026-11-09): the back end was still a skeleton, and the goal is to learn .NET |
| DB | **PostgreSQL** |
| Proxy / HTTPS | **Caddy** (automatic Let's Encrypt certificates) |
| Deployment | **Docker Compose** on a Linux VM |

## 1. Target architecture

```
User ─► DNS (<name>.is-a.dev, A record) ─► Public IP of the Oracle VM
                                                      │
                                   Caddy :80/:443 (automatic HTTPS)
                                    ├─ /           → static Angular SPA
                                    └─ /api/*      → Back end (ASP.NET Core); e.g. GET /api/health
                                                      │
                          internal Docker network (no published ports)
                                    └─ Back end ─► PostgreSQL (when a feature needs it)
Extras: backups (restic), monitoring (Uptime Kuma), CI/CD (GitHub Actions + GHCR)
```

The front end and the API are served from the same origin (`/` and `/api`), so there is no CORS.

## 2. Execution order

The order is not the phase numbering, because the is-a.dev PR **requires a preview of the site** and
Let's Encrypt **requires the DNS to already resolve**. Practical sequence:

1. Phase 0 (local) and Phase 1 (Oracle account) — can be done in parallel.
2. Phase 2: create and secure the VM.
3. Phase 3: Caddy with a placeholder page, using a temporary hostname such as `1-2-3-4.sslip.io` (see Phase 4).
4. Phase 4: PR to is-a.dev with that placeholder as the preview.
5. Phases 5-9: DB, front end, back end, CI/CD, operations.

## 3. Phases

### Phase 0 · Local setup
- [x] Monorepo: `/frontend`, `/backend`, `/infra`, `/docs` (folders created, with a base `.gitignore`).
- [x] Tools installed (2026-11-09): Git 2.56, Docker 29.8 (Docker Desktop), Node 26.13.0 LTS and npm 11.20,
      Angular CLI 22.2.6. Note: `node`/`ng` were not on the PATH of terminals that were already open; open a new one.
- [x] SSH key generated (`~/.ssh/id_ed25519`, comment `website`). The **public** key is the one pasted into Oracle;
      the private key never leaves your machine and is not committed to the repo.
- [x] GitHub account ready (needed for is-a.dev and for GHCR/Actions). GitHub CLI 2.103 installed and logged in
      (account `LeandroVP`). **Private** repo <https://github.com/LeandroVP/website>, with `origin` configured.

### Phase 1 · Oracle Cloud sign-up (yes, you have to sign up)
Requirements: email, phone number for SMS and a **credit card** (Oracle states that it is normally used only for
verification and is not charged unless you upgrade). One account per email/phone/card.
Virtual cards (Revolut, Privacy…) and sometimes debit/prepaid cards tend to be rejected ⚠️ (anecdotes, not official policy).

- [ ] Go to <https://signup.oraclecloud.com> and complete the form (captcha, SMS, card verification).
      A small temporary hold may appear and is released automatically.
- [ ] **Home region: US East (Ashburn) (`us-ashburn-1`)**. It cannot be changed afterwards and Always Free
      compute resources can only be created there. It is cited as the region with the most reliable ARM capacity ⚠️
      (community opinion). Check that it appears as an option in the sign-up dropdown.
- [ ] Enable MFA on the account.
- [ ] Create a **budget/cost alert** (Billing → Budgets) at €1 so you find out about any charge.
- [ ] Check the current limits in the console. According to several sources, Always Free A1 went from
      4 OCPU/24 GB to **2 OCPU/12 GB** (1,500 OCPU-hours and 9,000 GB-hours/month) ⚠️ the reported effective date is
      inconsistent (Jun–Aug 2026). Official reference: <https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm>.

### Phase 2 · VM and hardening
- [ ] Create a `VM.Standard.A1.Flex` instance, **2 OCPU / 12 GB** (do not exceed the limit), Ubuntu LTS arm64,
      50-100 GB boot disk (the free total is 200 GB), paste the public SSH key.
- [ ] If you get **"Out of capacity"**: retry at another time/AD, or consider upgrading to *Pay As You Go*
      (mentioned as a way to get better capacity while staying within the free limits ⚠️ unconfirmed;
      with the €1 budget alert active).
- [ ] Reserve the public IP (so it does not change) and write it down.
- [ ] In the **VCN → Security List**: open TCP 22 (ideally only from your IP), 80 and 443.
- [ ] On the VM: non-root user, `PasswordAuthentication no`, `ufw` (22/80/443), `fail2ban`,
      `unattended-upgrades`. Note: Oracle images ship their own `iptables` rules that also block 80/443.
- [ ] Install Docker Engine + the Compose plugin.
- [ ] Keep some load running so the instance is not a candidate for **idle reclamation** (threshold ~15-20 % of
      CPU/network/memory depending on the source ⚠️): Uptime Kuma and the back end itself help; otherwise, a light cron job.
- [ ] Snapshot/backup of the boot volume once it is configured.

### Phase 3 · Caddy + placeholder
- [x] `infra/docker-compose.yml` with Caddy and a `Caddyfile` with SPA fallback and basic security headers
      (it now serves the Angular build; see Phase 7). The address comes from `SITE_ADDRESS` (`infra/.env.example`;
      default `localhost`). Tested locally with Docker: `/` returns 200.
- [x] **Local HTTPS**: with `SITE_ADDRESS=localhost` Caddy serves HTTPS (TLS 1.3) using its internal CA and redirects
      HTTP to HTTPS (308). Do **not** use `:80`: Caddy then listens on port 80 only, and `https://localhost` fails with
      a connection error (Firefox: `PR_END_OF_FILE_ERROR`) because nothing listens on 443. The browser shows a
      certificate warning until Caddy's root CA is trusted (copy it with
      `docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt .` and import it as an authority).
- [ ] Test HTTPS with `https://<IP-with-dashes>.sslip.io` (sslip.io resolves that IP; Caddy obtains the
      certificate automatically). ⚠️ third-party service, only for bootstrapping.

### Phase 4 · is-a.dev subdomain
Docs: <https://docs.is-a.dev/> · FAQ: <https://docs.is-a.dev/faq/> · Structure: <https://docs.is-a.dev/domain-structure/>

- [ ] Read the FAQ and terms. Relevant rules: the root subdomain must relate to software development
      (a developer portfolio fits); **NS records are not granted for self-hosting**, so we use A/AAAA/CNAME records.
- [ ] Choose a name: lowercase, alphanumeric and dashes; check that `domains/<name>.json` does not already exist in the repo.
- [ ] **Fork** <https://github.com/is-a-dev/register>.
- [ ] Create `domains/<name>.json`, for example:
      ```json
      {
        "owner": { "username": "YOUR_GITHUB_USERNAME", "email": "you@mail" },
        "records": { "A": ["VM.PUBLIC.IP"] }
      }
      ```
      ⚠️ **Copy** the exact schema (`owner` fields, use of `proxied`) from the repo/docs examples,
      not from here. Leave `proxied` disabled at first.
- [ ] Validate the JSON (jsonlint or the repo's own validation).
- [ ] Open the PR using the repo template, including a **link + screenshot** of the placeholder (Phase 3).
- [ ] Wait for review and merge; propagation can take up to ~24 h.
- [ ] Once it resolves: change the `Caddyfile` address to `<name>.is-a.dev`, reload and check the certificate.
- [ ] Keep the domain as a variable (`.env`) so it can be changed if the subdomain disappears.

> If you later want Cloudflare Tunnel/your own DNS, you will need your own domain (paid, cheap):
> with is-a.dev you cannot delegate the DNS.

### Phase 5 · PostgreSQL
- [x] `postgres:17-alpine` container in `infra/docker-compose.yml` with a persistent volume, healthcheck and **no
      published port** (internal network only). Tested locally: it starts healthy and answers queries.
- [x] Dedicated user/DB (`website`), **mandatory** password from `infra/.env` (not in git; template in
      `.env.example`). Later: SOPS or Docker secrets.
- [ ] Choose a migration tool depending on the back end.
- [ ] Scheduled `pg_dump` script (completed in Phase 9).

### Phase 6 · OpenAPI contract and back end
> The API is minimal on purpose: today it only has `GET /api/health`, and the front page shows OK / :( depending on
> whether it can reach it. Endpoints are added one at a time, as the site needs them.

- [x] **OpenAPI contract in [openapi.yaml](openapi.yaml)** (OpenAPI 3.1, linted with Redocly in CI): today only
      `GET /api/health`.
- [x] Back end: **ASP.NET Core (.NET 10)** in `backend/` (`src/Website.Api`, `tests/Website.Api.Tests`,
      `Website.slnx`). Run it with `dotnet run --project src/Website.Api` (port 3000) and test it with `dotnet test`,
      both from `backend/`.
- [x] Back end: `infra/backend.Dockerfile` (SDK image publishes, `aspnet:10.0-alpine` runs as the unprivileged user,
      port 3000, healthcheck), `backend` service in compose with **no published port**, and `/api/*` proxied by Caddy
      (which waits for the back end to be healthy). Verified 2026-11-19 with `docker compose up --build`: the image
      builds, runs as the unprivileged `app` user, is healthy, `https://localhost/api/health` answers
      `{"status":"ok"}` through Caddy, the back end is not reachable directly, and with the back end stopped Caddy
      answers 502.
      **Postgres was removed from `infra/docker-compose.yml`** because nothing uses it yet; add it back when the
      first feature needs a database (Phase 5).
- [ ] Generate the TypeScript client for Angular (`openapi-generator` or `ng-openapi-gen`).

### Phase 7 · Angular front end
- [x] **Skeleton created in `frontend/`** (Angular 22.2, CSS, router, Vitest tests, `--zoneless`, no SSR). No
      `zone.js` in the dependencies; `ng build` and `ng test` pass. The build output goes to `dist/frontend/browser/`.
- [ ] State with `signal`/`computed`/`resource` and forms with Signal Forms as the screens are built.
- [x] **Static SPA** served by Caddy (decided, no SSR). The fallback to `index.html` is already in the `Caddyfile`
      (Phase 3), so any router route (e.g. a future `/projects`) works on reload.
- [ ] Pages: public portfolio (home, about, projects, contact...).
- [x] `infra/web.Dockerfile` multi-stage (Node 26 builds → Caddy serves `dist/frontend/browser`), with `.dockerignore`.
      `docker compose` builds the `caddy` image. Tested locally: `/` is Angular, unknown paths fall back to the SPA,
      JS is served with gzip. The image also builds for **arm64** (the VM is ARM) in CI (Phase 8).
- [x] Angular's default welcome page replaced by a `Home` component with a "Coming soon" placeholder (lazy-loaded
      on the `/` route), ready to show in the is-a.dev PR. `ng build` and `ng test` pass.

### Phase 8 · CI/CD
- [x] GitHub Actions (`.github/workflows/ci.yml`): OpenAPI lint, back-end typecheck/test/build, front-end test/build, and
      **multi-arch (amd64 + arm64)** image builds with `docker buildx` (the VM is ARM) for `web` and `backend`, pushed to
      GHCR (`ghcr.io/leandrovp/website-web` and `website-backend`, private) only on pushes to `main`. First run green.
      Compile stages run on the runner's architecture instead of under QEMU. ⚠️ I could not inspect the published
      manifests: the `gh` token has no `read:packages` scope.
- [ ] Deployment: SSH to the VM → `docker compose pull && docker compose up -d`.
- [ ] Optional later, to learn IaC: OpenTofu (create the VM) + Ansible (configure it).

### Phase 9 · Operations
- [ ] **Backups**: `pg_dump` (+ volumes with persistent data, if any) → `restic` to external storage (e.g. Backblaze B2,
      which has a small free tier ⚠️ verify). **Test a real restore.** Backups cannot live only on Oracle.
- [ ] Monitoring: Uptime Kuma (and optionally Prometheus + Grafana + Loki).
- [ ] Docker log rotation; watch disk usage.
- [ ] Update schedule (base images, OS, certificates).

## 4. Risks

| Risk | Mitigation |
|---|---|
| Oracle changes the free tier, reclaims the VM or suspends the account | Everything in Docker + light IaC; external backups; plan B on GCP/VPS |
| Lack of ARM capacity when creating the VM | Retry at another time or availability domain (the region is already fixed), consider PAYG with a budget alert |
| is-a.dev revokes or rejects the subdomain | Domain as a variable; option of a cheap own domain |
| Data loss | restic backups + restore test |
| Attack surface (SSH, public endpoints) | Phase 2 hardening, input validation, updates |

## 5. Open decisions
- Subdomain name: **not needed yet**. It is chosen on reaching Phase 4, when there is a VM with a placeholder
  to show in the PR. Until then we work with the IP or with `sslip.io`.

Closed: Oracle region (`us-ashburn-1`), Angular as an SPA, back end = ASP.NET Core (.NET 10).

## 6. Sources
- Oracle Always Free: <https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm> · <https://docs.oracle.com/iaas/Content/FreeTier/freetier.htm>
- ARM tier cut: <https://infoq.com/news/2026/07/oracle-cloud-free-tier-limits/> · <https://linuxiac.com/oracle-quietly-cuts-free-tier-ampere-a1-resources-in-half/>
- is-a.dev: <https://docs.is-a.dev/faq/> · <https://docs.is-a.dev/domain-structure/> · <https://github.com/is-a-dev/register>
- Cloudflare Tunnel (in case there is an own domain): <https://flaviocopes.com/cloudflare-tunnel/>
- Angular 22: <https://dev.to/rigole/angular-22-is-here-everything-you-need-to-know-4g3c>
