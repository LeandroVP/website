# website

Personal website and portfolio of Leandro Vega Palma, built from scratch to showcase an end-to-end stack: an Angular
front end, an ASP.NET Core back end, Caddy, Docker and a CI/CD pipeline on GitHub, using open source tools at a cost
of about €0.

## Planned stack

| Layer | Technology |
|---|---|
| Front end | Angular (standalone, signals, zoneless) |
| Back end | ASP.NET Core on .NET 10 (contract in `docs/openapi.yaml`) |
| Database | PostgreSQL |
| Proxy / HTTPS | Caddy (automatic Let's Encrypt) |
| Deployment | Docker Compose on an Oracle Cloud Always Free VM (ARM) |
| Domain | `<name>.is-a.dev` (free subdomain) |
| CI/CD | GitHub Actions + GHCR |

## Where we are

Working today: a one-page portfolio (Angular, with light and dark mode) and a small status dot that checks a minimal
ASP.NET Core API (green if it can reach it, red if not), Docker images for both, and a GitHub Actions pipeline with a
protected `main` branch. Next: an English/German version and deployment to a server (see the plan).

## Run it on your machine

You need two terminals, one per piece.

```
# Terminal 1: the back end (listens on http://localhost:3000)
cd backend
dotnet run --project src/Website.Api

# Terminal 2: the front end (open http://localhost:4200)
cd frontend
npm install        # only the first time
npm start
```

- Both running: the page shows a green **OK**.
- Stop the back end (Ctrl+C in terminal 1) and reload the page: it shows **:(**.

How it works: the page asks `/api/health`; `ng serve` forwards anything under `/api` to the back end
(see `frontend/proxy.conf.json`). In production, Caddy does that same forwarding.

Tests: `dotnet test` (in `backend/`) and `npm test` (in `frontend/`).

## Run it with Docker (like production)

Docker Desktop must be open. From the `infra/` folder:

```
docker compose up --build     # builds both images and starts everything
```

Open https://localhost (the browser warns about the certificate: that is expected locally, accept it).
Stop everything with `Ctrl+C`, or `docker compose down` if you started it with `-d`.

## Translations

The site is available in English and German with Angular's built-in i18n: the production build makes one version per
language, served at `/en/` and `/de/` (the root redirects to `/en/` for now). Every text a visitor reads is marked in
the templates (`i18n="@@some.id"`) and has a stable id, so rewording the English does not break a translation. Names,
technology names and acronyms are deliberately not marked.

- `npm start` runs the English version and `npm run start:de` the German one (in `frontend/`). After changing
  `angular.json`, restart the dev server: a running one only reads it at startup.
- `npm run i18n:extract` writes all marked texts to `frontend/src/locale/messages.xlf` (the English source).
- German lives in `frontend/src/locale/messages.de.xlf`. When you add or change a text: extract, then add the German
  text to that file. It uses Swiss spelling (`ss`, never `ß`).
- `npm run i18n:check` checks that every text has a German translation (CI runs it too). The production build also
  fails when a text has no entry at all in the German file.

## Structure

```
website/
├─ docs/        # plan, OpenAPI, decisions
├─ frontend/    # Angular
├─ backend/     # API
└─ infra/       # docker-compose, Caddyfile, deployment scripts
```

## How we work (the daily loop)

`main` is the version that is always good. Nobody commits to it directly: every change travels on its own
short branch, goes through a pull request (PR), and is merged only when the automatic checks (CI) are green.

```
git switch main
git pull                                  # 1. start from the latest main
git switch -c feat/short-name             # 2. one new branch per small change
# ...edit, then run the tests: `dotnet test` in backend/, `npm test` in frontend/
git add <files>
git commit -m "Area: what changed"        # 3. small commits, say what and why
git push -u origin feat/short-name        # 4. send the branch to GitHub
gh pr create --fill                       # 5. open the PR; CI starts by itself
```

6. Wait for the checks on the PR. Green: click **Rebase and merge** (it keeps each of your small
   commits on `main`, in a straight line). GitHub deletes the branch on its side by itself.
   Red: open the failing check, read the log, fix, commit and push again (the PR updates itself).
7. Clean up locally: `git switch main`, `git pull`, `git branch -d feat/short-name`.
   Git may answer "not fully merged" because Rebase and merge rewrites the commits; if the PR shows as merged,
   `git branch -D feat/short-name` is safe.

Rules: one idea per PR (small enough to explain in two sentences), branch names start with `feat/`, `fix/`,
`chore/` or `docs/`, and never merge a red PR.

What CI checks (see `.github/workflows/ci.yml`): the OpenAPI file is valid, the back end builds and passes its tests,
the front end passes its tests and builds, and both Docker images build (for amd64 and arm64). Images are only
published to GHCR when something lands on `main`, never from a PR.

Each check runs only when its part of the repo changed (a job that has nothing to check shows as "skipped", which
counts as passed):

| Check | Runs when these change |
|---|---|
| OpenAPI contract | `docs/openapi.yaml` |
| Workflow lint (actionlint) | anything in `.github/` |
| Back end (build, test) | `backend/**` |
| Front end (test, build) | `frontend/**` |
| Image backend | `backend/**`, `infra/backend.Dockerfile`, `.dockerignore` |
| Image web | `frontend/**`, `infra/web.Dockerfile`, `infra/Caddyfile`, `.dockerignore` |

A change to the CI files themselves runs everything; a change only to docs (`README.md`, `docs/PLAN.md`...) runs
nothing except "Detect changes", which always runs.

## Status

Early stage. All steps, open decisions and risks are in [docs/PLAN.md](docs/PLAN.md).
