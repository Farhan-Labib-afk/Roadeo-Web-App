# Roadeo Frontend

Frontend-only Vite + React + TypeScript application for the Roadeo peer-to-peer car rental experience.

Current scope:

- frontend only
- mock data plus `localStorage`
- local Docker support for the frontend runtime
- no backend or Postgres integration yet

Current implementation status:

- completed route groups: public entry, full rentee flow through trips, renter flow through listings and bookings
- partially started beyond the original order: shared utility work (`Inbox` complete, `UnifiedProfile` pending)
- remaining placeholder routes: `UnifiedProfile`
- frontend CI currently enforces `lint`, `test`, and `build`, with GitLab Pages deployment from `main`

## Requirements

- Node.js `20`
- npm `10+`

The frontend includes [`./.nvmrc`](./.nvmrc) to keep the local Node version aligned with CI.

## Local Development

From `roadeo/frontend`:

```bash
npm ci
npm run dev
```

Useful commands:

```bash
npm run lint
npm run test
npm run build
npm run build:pages
npm run preview
```

`npm run build:pages` creates the normal production build and also copies `dist/index.html` to `dist/404.html` so GitLab Pages can serve deep links for the SPA.

## Docker

The repo now includes a frontend-only Docker setup.

From the repo root:

```bash
docker compose build frontend
docker compose up frontend
```

Default URL:

```text
http://localhost:4173
```

For Docker-specific details, see [`../docs/FRONTEND_DOCKER.md`](../docs/FRONTEND_DOCKER.md).

For the documented reason backend/database containers are not in scope yet, see [`../docs/CONTAINER_SCOPE_AND_HANDOFF.md`](../docs/CONTAINER_SCOPE_AND_HANDOFF.md).

## GitLab CI/CD

The root [`../../.gitlab-ci.yml`](../../.gitlab-ci.yml) defines a frontend-only pipeline for this phase.

For a fuller project-facing guide, see [`../docs/FRONTEND_GITLAB_CICD.md`](../docs/FRONTEND_GITLAB_CICD.md).

Pipeline behavior:

- merge requests run `frontend:lint`, `frontend:test`, and `frontend:build`
- `main` runs `frontend:lint`, `frontend:test`, `frontend:build`, and `pages`
- duplicate branch pipelines are suppressed when the branch already has an open merge request
- frontend jobs only run when `.gitlab-ci.yml` or files under `roadeo/frontend` change

Docker is currently for local/frontend runtime only. GitLab CI does not build or publish container images in this phase.

## GitLab Pages Deployment

Deployment is static GitLab Pages hosting from `main`.

Important details:

- the Vite base path is resolved from `VITE_BASE_PATH` first
- if `VITE_BASE_PATH` is not set, the build falls back to the path portion of `CI_PAGES_URL`
- if neither is set, the app builds with `/`
- the router stays on `createBrowserRouter`; it does not switch to hash routing

The deployed site URL is the GitLab Pages environment URL exposed by `CI_PAGES_URL`.

## SPA Deep Links

This frontend uses browser-history routing. For GitLab Pages:

- `dist/404.html` is published alongside `index.html`
- direct deep links such as `/owner` or `/rentee/dashboard` should still render the SPA
- first-load deep links may still return an HTTP `404` status even though the page content loads correctly

## Suggested Project Settings

In GitLab:

- protect `main`
- require successful pipelines before merge
- use merge requests as the path into `main`
- verify GitLab Pages is enabled for the project and that a runner is available
