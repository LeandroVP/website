# website — Infrastructure and architecture plan

Personal learning project: portfolio + CV generator, with the whole stack built by us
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
| `/cv` route | Front-end route that **sends a JSON to the API** to generate the CV. A validated form is added on top of it later |
| PDF rendering engine | **pdfmake in the back end** (Node library, no browser). Tested with a spike before being considered final (section 4.3) |
| CV images | **Base64 inside the JSON**, maximum **2 MB per image** |
| Access to `/cv` | **Public**: anyone can generate a CV, no login. Requires anti-abuse protection (section 4.4) |
| Back end | **Node + TypeScript with Fastify 5** (decided 2026-11-09; fits pdfmake and validates against the OpenAPI) |
| DB | **PostgreSQL** |
| Proxy / HTTPS | **Caddy** (automatic Let's Encrypt certificates) |
| Deployment | **Docker Compose** on a Linux VM |
| Flagship feature | CV generator from data and images supplied by the user (section 4) |

## 1. Target architecture

```
User ─► DNS (<name>.is-a.dev, A record) ─► Public IP of the Oracle VM
                                                      │
                                   Caddy :80/:443 (automatic HTTPS)
                                    ├─ /           → static Angular SPA (includes the /cv route)
                                    └─ /api/*      → Back end (Node/TS); e.g. POST /api/cv receives the JSON
                                                      │
                          internal Docker network (no published ports)
                                    ├─ Back end ─► PostgreSQL
                                    └─ Back end ─► PDF generation with pdfmake (in the same process)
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
5. Phases 5-9: DB, front end, back end, CV, CI/CD, operations.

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
- [ ] After the first deployment, check that the back end sees **real client IPs** (e.g. in its logs or by testing the
      rate limit from two networks). ⚠️ Not verifiable locally: Docker Desktop on Windows NATs every request to the same
      internal address, so locally all clients look like one. If real IPs are not preserved on the VM, rate limiting
      would treat all users as a single client.
- [ ] Keep some load running so the instance is not a candidate for **idle reclamation** (threshold ~15-20 % of
      CPU/network/memory depending on the source ⚠️): Uptime Kuma and the back end itself help; otherwise, a light cron job.
- [ ] Snapshot/backup of the boot volume once it is configured.

### Phase 3 · Caddy + placeholder
- [x] `infra/docker-compose.yml` with Caddy and a `Caddyfile` with SPA fallback and basic security headers
      (it now serves the Angular build; see Phase 7). The address comes from `SITE_ADDRESS` (`infra/.env.example`;
      default `localhost`). Tested locally with Docker: `/` and `/cv` return 200.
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
- [x] **Draft v0.1 in [openapi.yaml](openapi.yaml)** (OpenAPI 3.1, passes Redocly): `POST /api/cv` (JSON → PDF),
      `GET /api/health` and errors in RFC 9457 format. `/cv` is public: explicit `security: []`.
- [x] CV JSON schema (subset of JSON Resume + `template`): `basics`, `work`, `education`, `skills`,
      `languages`, with maximum lengths on every field. It will be the **basis for validation** in the API and the form.
- [x] Images as **base64 inside the JSON** with `contentType` (PNG/JPEG) and `data` (no `data:` prefix). Maximum
      **2 MB decoded** (2,796,204 base64 characters). For now only **one photo** (`basics.photo`); per-company/education
      logos can be added later.
- [ ] Review the draft: missing fields (projects, certifications…), available templates, and portfolio endpoints.
- [ ] Confirm the proposed limits: 3 MB for the whole request and the rate-limit threshold.
- [x] Back end decided: **Node + TypeScript + Fastify 5**, in `backend/`. Skeleton done: `GET /api/health`, tests with
      Vitest, `tsc` compiles to `dist/` and it starts. (TypeScript 7 and Node 26.)
- [x] Back end: `POST /api/cv` is validated against the `CvRequest` schema loaded from `docs/openapi.yaml` (single
      source of truth), with errors as problem+json: 400 (with the path of each failing field), 413 (3 MB body
      limit), 415 (JSON only) and 404. Unknown properties are rejected (Fastify's default would silently drop them) and
      types are not coerced. Privacy: error responses and logs never contain request content. Valid requests return a
      temporary 501 until the pdfmake step. 15 tests, also checked against the compiled build with real requests.
- [x] Back end: real image validation: strict base64 (no `data:` prefix), PNG/JPEG file signature that must match the
      declared `contentType`, and a 2 MiB limit on the decoded size (413 above it; a base64 string longer than the schema
      allows is also a 413, not a 400). 10 new tests (25 in total).
- [x] Back end: per-IP rate limiting on `POST /api/cv` with `@fastify/rate-limit`, configurable through
      `RATE_LIMIT_MAX` (default 10) and `RATE_LIMIT_WINDOW_SECONDS` (default 60); invalid values fail at startup. Answers
      429 as problem+json with `Retry-After`, counts invalid requests too, rejects before the body is read and never
      limits `/api/health`. The in-memory counter is fine for a single instance. ⚠️ The client IP comes from
      `X-Forwarded-For`, so the back end must only be reachable through Caddy (no published port) or it could be forged.
      8 new tests (33 in total).
- [x] Back end: `infra/backend.Dockerfile` (multi-stage, runs as the unprivileged `node` user, with a healthcheck),
      `backend` service in compose with **no published port**, and `/api/*` proxied by Caddy (which waits for the back end
      to be healthy). Tested end to end over HTTPS: health, SPA routes, 501/400/413 as problem+json, rate limit, and a
      forged `X-Forwarded-For` does not bypass it (Caddy overwrites it). The body-size limit is deliberately **not**
      set in Caddy: its 413 has an empty body, while the back end answers with the problem+json the contract promises.
- [ ] Back end: PDF generation with pdfmake (spike, pending).
- [ ] Generate the TypeScript client for Angular (`openapi-generator` or `ng-openapi-gen`).

### Phase 7 · Angular front end
- [x] **Skeleton created in `frontend/`** (Angular 22.2, CSS, router, Vitest tests, `--zoneless`, no SSR). No
      `zone.js` in the dependencies; `ng build` and `ng test` pass. The build output goes to `dist/frontend/browser/`.
- [ ] State with `signal`/`computed`/`resource` and forms with Signal Forms as the screens are built.
- [x] **Static SPA** served by Caddy (decided, no SSR). The fallback to `index.html` is already in the `Caddyfile`
      (Phase 3), so router routes (`/cv`, etc.) work on reload.
- [ ] Pages: public portfolio + `/cv` route.
- [ ] `/cv` route, first version: sends a JSON to `POST /api/cv` and shows/downloads the result.
- [ ] `/cv` route, second version: form with validation (Signal Forms) on top, which builds that JSON.
- [x] `infra/web.Dockerfile` multi-stage (Node 26 builds → Caddy serves `dist/frontend/browser`), with `.dockerignore`.
      `docker compose` builds the `caddy` image. Tested locally: `/` is Angular, `/cv` falls back to the SPA,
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

## 4. CV generation module

### 4.1 Requirement
The user supplies structured data (experience, education, skills, etc.) and images (photo, logos) and gets a
PDF CV, with the option to choose a template.

Decided flow:
1. The generator is just another front-end route: `/cv`.
2. The route sends a **JSON** to our API (`POST /api/cv`), which generates the CV.
3. A **validated form** that builds that JSON is added on top afterwards.

Viewing the CV **inside the site** (preview) does not need any PDF engine: Angular itself can render it
with HTML/CSS. The PDF engine is only needed to **generate the PDF file on the server**.

### 4.2 Node libraries researched

| Option | What it is | Fit |
|---|---|---|
| **Puppeteer / Playwright** | Headless browser that prints HTML/CSS to PDF | **Best fit on fidelity**: a CV is HTML/CSS; modern CSS templates, fonts and full fidelity. Cost: Chromium dependency (RAM, large Docker image, ARM). |
| **JSON Resume** (`resumed` / `resume-cli`) | Standard CV schema in JSON + CLI/API to render with themes and export PDF (uses Puppeteer) | **A very good starting point for the data model** and for ready-made themes. `resumed` is the lightweight, modern reimplementation; the original `resume-cli` is archived (moved to the jsonresume.org monorepo). Some themes produce 2 pages by default. |
| **pdfmake** | Declarative PDF from a JSON object; no browser | Lightweight and Chromium-free; less fine-grained layout control; images OK. A good alternative if we want to avoid Chromium. |
| **@react-pdf/renderer** | PDF with React components | Only makes sense if the back end uses React; does not fit Angular. |
| **PDFKit** | Low-level API | Too much work to lay out CVs. |
| **jsPDF** | Designed for the browser | Not its natural habitat in Node. |
| **html-pdf / wkhtmltopdf** | Obsolete engines | **Avoid.** |

Extras (from my own knowledge, ⚠️ not verified in this research): **Gotenberg** (HTTP API in Docker that wraps
Chromium, avoids putting Chromium in the back end), **sharp** (resize/optimize uploaded images, works on ARM),
**Typst** (modern typesetting alternative with Node bindings).

### 4.3 PDF rendering engine — decided: pdfmake (to be tested)
**pdfmake** is used in the back end: a Node library that builds the PDF from a declarative object, with no
browser or extra container. Playwright/Chromium is ruled out: it would only be useful to convert HTML to PDF on the
server, not to view the CV on the site (Angular does that with HTML/CSS). The other options evaluated were
browser printing (option A) and headless Chromium (option C).

Test plan: a **spike** with a sample CV (with a base64 photo) to check that pdfmake gives an acceptable
layout. If it does not, we re-evaluate (Chromium as the alternative).

Decisions that do not depend on the engine:
1. **Data model**: based on the **JSON Resume** schema + our own fields (images, ordering, chosen template). It is a standard,
   with validation and existing themes (although JSON Resume HTML themes are not usable with pdfmake: only the schema is).
2. **No persistence**: the service is *stateless*; it receives the JSON, returns the PDF and stores nothing. This avoids keeping
   personal data of strangers and simplifies backups.

### 4.4 Points to validate early (spike in Phases 6-7)
- [ ] pdfmake spike: 1-page test CV with a photo, page breaks and embedded fonts.
- [ ] Test pdfmake on **arm64** on the real VM (it is plain JS, but check for native dependencies if any).
- [ ] Server-side JSON validation against the OpenAPI schema (the front-end form is not enough: the API is public).
- [x] Images: PNG/JPEG only, checking the **real content** (file signature) and not just the extension or the
      declared type, and a **maximum of 2 MB decoded** per image. The number of images per CV is limited by the schema
      (only one photo for now).
- [ ] **Public endpoint protection**: per-IP *rate limiting* (in Caddy or in the back end), a limit on total request
      size, a time and concurrency limit per generation, and consider a captcha if there is abuse.
- [ ] Privacy: a CV contains personal data; do not store it (stateless) and **do not log request contents**.

## 5. Risks

| Risk | Mitigation |
|---|---|
| Oracle changes the free tier, reclaims the VM or suspends the account | Everything in Docker + light IaC; external backups; plan B on GCP/VPS |
| Lack of ARM capacity when creating the VM | Retry at another time or availability domain (the region is already fixed), consider PAYG with a budget alert |
| is-a.dev revokes or rejects the subdomain | Domain as a variable; option of a cheap own domain |
| pdfmake does not give the expected layout quality | Early spike; if it fails, re-evaluate Chromium (separate container, queue, limits) |
| Abuse of the public `/api/cv` endpoint (spam, mass requests, malicious images) | Rate limiting, size/time limits, strict validation of the JSON and the images, captcha if needed |
| Data loss | restic backups + restore test |
| Attack surface (SSH, public endpoint, received images) | Phase 2 hardening, input validation, updates |

## 6. Open decisions
- Subdomain name: **not needed yet**. It is chosen on reaching Phase 4, when there is a VM with a placeholder
  to show in the PR. Until then we work with the IP or with `sslip.io`.
- Final *rate limiting* thresholds: the default is 10 requests per minute per IP (configurable); the 3 MB body limit is
  a proposal. Both are easy to change, so they can be confirmed once real usage is known.
- Captcha from the start or only if abuse appears?

Closed: Oracle region (`us-ashburn-1`), Angular as an SPA, `/cv` as a front-end route that sends a JSON to the API,
PDF engine = pdfmake (to be tested with a spike), base64 images with a 2 MB maximum, public generator,
back end = Node + TypeScript + Fastify.

## 7. Sources
- Oracle Always Free: <https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm> · <https://docs.oracle.com/iaas/Content/FreeTier/freetier.htm>
- ARM tier cut: <https://infoq.com/news/2026/07/oracle-cloud-free-tier-limits/> · <https://linuxiac.com/oracle-quietly-cuts-free-tier-ampere-a1-resources-in-half/>
- is-a.dev: <https://docs.is-a.dev/faq/> · <https://docs.is-a.dev/domain-structure/> · <https://github.com/is-a-dev/register>
- Cloudflare Tunnel (in case there is an own domain): <https://flaviocopes.com/cloudflare-tunnel/>
- PDF libraries: <https://dev.to/handdot/generate-a-pdf-in-js-summary-and-comparison-of-libraries-3k0p> · <https://apitemplate.io/blog/how-to-convert-html-to-pdf-using-node-js/>
- JSON Resume / resumed: <https://npmjs.com/package/resumed-cli> · <https://github.com/jsonresume/resume-cli>
- Angular 22: <https://dev.to/rigole/angular-22-is-here-everything-you-need-to-know-4g3c>
