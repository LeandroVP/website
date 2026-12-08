# website

Personal website and portfolio of Leandro Vega Palma, built from scratch to showcase an end-to-end stack: an Angular
front end, an ASP.NET Core back end, Caddy, Docker and a CI/CD pipeline on GitHub, using open source tools at a cost
of about €0.

**Live:** <https://leandrovp.github.io/website/>

## Stack

| Layer | Technology |
|---|---|
| Front end | Angular (standalone, signals, zoneless) |
| Hosting | GitHub Pages (static files) |
| Back end | ASP.NET Core on .NET 10 (contract in `docs/openapi.yaml`); not deployed yet |
| Database | PostgreSQL (planned) |
| Local production-like run | Docker Compose with Caddy |
| CI/CD | GitHub Actions + GHCR |

## Where we are

Working today: a one-page portfolio in English and German (Angular, with light and dark mode), published on GitHub Pages;
a minimal ASP.NET Core API (only `GET /api/health` for now, not used by the page); Docker images for both; and a
protected `main` branch with CI. Next: the first feature that needs the back end (see the plan).

## Publishing

A change to `frontend/` that lands on `main` is published by `.github/workflows/pages.yml`. It runs
`npm run build:pages`, which builds for the path `/website/` and then writes `en.html`, `de.html` and `404.html`
(`frontend/scripts/pages.mjs`): GitHub Pages only serves files, so each address needs one. The same script adds what
search engines and link previews read without running JavaScript (description, alternate language, preview card).

## Run it on your machine

The page does not need the back end. From `frontend/`:

```
npm install        # only the first time
npm start          # open http://localhost:4200
```

The back end runs on its own: `dotnet run --project src/Website.Api` in `backend/` (listens on http://localhost:3000,
try `/api/health`).

`ng serve` forwards anything under `/api` to the back end (see `frontend/proxy.conf.json`); with Docker, Caddy does
that same forwarding.

Tests: `dotnet test` (in `backend/`) and `npm test` (in `frontend/`).

## Run it with Docker (like production)

Docker Desktop must be open. From the `infra/` folder:

```
docker compose up --build     # builds both images and starts everything
```

Open https://localhost (the browser warns about the certificate: that is expected locally, accept it).
Stop everything with `Ctrl+C`, or `docker compose down` if you started it with `-d`.

## Translations

The site is available in English and German, and the visitor can switch language without the page reloading. The two
languages are plain JSON files in `frontend/src/app/i18n/` (`en.json`, `de.json`), bundled into the app. The language
is part of the address: `/en` and `/de` are two routes of the same app, and the switch is a link between them. A text in
a template is `{{ 'hero.headline' | t }}`, and the key is checked while compiling, so a typo is an error.

- To change a text, edit it in both JSON files. To add one, add the same key to both: a key missing in German does not
  compile, and the tests also check for empty texts, `ß` (the German uses Swiss spelling: `ss`), leftover markup and
  texts that were just copied from English.
- Names, technology names and acronyms (Angular, TDD, CI/CD...) are not translated, so they are not in the files.
- The bare address (`/`) goes to `/de` when the browser's **first** language is German, otherwise to `/en`. The app
  does it on GitHub Pages and in `npm start`; with Docker, Caddy does it on the server (`infra/Caddyfile`). A link to
  `/en` or `/de` always shows that language.
- Still to do, optionally: prerendering, so that crawlers that do not run JavaScript also see the full text.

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

**On your own computer:** a git pre-commit hook (`.githooks/pre-commit`) checks images before they enter the history. If
a commit contains an image under `frontend/public/`, it runs `frontend/scripts/check-images.mjs` (no camera, date or
GPS metadata, nothing over 300 KB) and blocks the commit when the check fails. `npm install` in
`frontend/` turns the hooks on (it runs `git config core.hooksPath .githooks`); to do it by hand, run that command. To
skip the hook once: `git commit --no-verify`. CI runs the same check, so a skipped hook still cannot get a bad image
merged.

## Status

Early stage. All steps, open decisions and risks are in [docs/PLAN.md](docs/PLAN.md).
