# Frontend GitLab CI/CD

This document describes the current GitLab CI/CD setup for the frontend in `roadeo/frontend`.

## Current Scope

- frontend only
- Vite + React + TypeScript
- static deployment through GitLab Pages
- local Docker support exists for frontend runtime
- no backend, Docker CI jobs, or Postgres jobs yet

That separation is intentional. Backend, database, and container CI/CD should be added later when those parts of the system exist. The current Docker setup is for local/frontend runtime only and does not change the GitLab Pages deployment path.

For the container handoff boundary, see `docs/CONTAINER_SCOPE_AND_HANDOFF.md`.

## Pipeline Overview

The root pipeline lives in `.gitlab-ci.yml`.

Implementation details:

- Node `20` runner image
- npm cache rooted at `roadeo/frontend/.npm`
- all frontend jobs run from `roadeo/frontend` with `npm ci`

Current stages:

- `verify`
- `deploy`

Current jobs:

- `frontend:lint`
- `frontend:test`
- `frontend:build`
- `pages`

## Trigger Behavior

The pipeline is scoped to frontend work for now.

- Merge request pipelines run validation only.
- Pushes to `main` run validation and deployment.
- Duplicate branch pipelines are suppressed when the branch already has an open merge request.
- Frontend jobs only run when `.gitlab-ci.yml` or files under `roadeo/frontend` change.
- The `pages` job deploys only from the default branch and publishes the root `public/` artifact required by GitLab Pages.

## Validation Jobs

### `frontend:lint`

- runs `npm run lint`
- uses the frontend working directory
- is intended to block merges when it fails

### `frontend:test`

- runs `npm run test`
- uses the current small Vitest suite
- currently covers login-page rendering, the disabled-auth login flow, and its role-based navigation path
- is intentionally narrow so it protects stable behavior without creating brittle UI tests

### `frontend:build`

- runs `npm run build`
- verifies the production build
- publishes the built `dist/` directory as a short-lived artifact for inspection

## Deployment Job

### `pages`

- runs only from `main`
- rebuilds the frontend for the GitLab Pages environment
- publishes the built site through the root `public/` artifact
- exposes the deployed site through the GitLab Pages environment URL

## GitLab Pages Behavior

The frontend keeps browser-history routing.

To support static hosting:

- Vite resolves the base path from `VITE_BASE_PATH` first
- if `VITE_BASE_PATH` is not set, the build falls back to the path portion of `CI_PAGES_URL`
- if neither is set, the app builds with `/`
- the router uses a basename derived from `import.meta.env.BASE_URL`
- `dist/index.html` is copied to `dist/404.html` during the Pages build path

This allows deep links such as `/owner` or `/rentee/dashboard` to render on GitLab Pages. On first load, some deep links may still return an HTTP `404` status even though the SPA content renders correctly.

## Local Verification

From `roadeo/frontend`:

```bash
npm ci
npm run lint
npm run test
npm run build
npm run build:pages
```

What to verify:

- `npm run lint` passes
- `npm run test` passes
- `npm run build` passes
- `dist/index.html` exists after build
- `dist/404.html` exists after `npm run build:pages`
- a non-root base path works when `VITE_BASE_PATH` is set

Example:

```bash
VITE_BASE_PATH=/preview-base/ npm run build:pages
```

## Required GitLab Settings

The repo config is in place, but these project settings still matter:

- protect `main`
- require successful pipelines before merge
- use merge requests as the path into `main`
- verify that GitLab Pages is enabled for the project
- verify that a runner is available for Node-based jobs

## Files Involved

Main CI/CD files:

- `.gitlab-ci.yml`
- `roadeo/frontend/package.json`
- `roadeo/frontend/vite.config.ts`
- `roadeo/frontend/src/app/routes.tsx`
- `roadeo/frontend/src/app/routerBase.ts`
- `roadeo/frontend/src/test/setup.ts`
- `roadeo/frontend/src/app/pages/auth/LoginPage.test.tsx`
- `roadeo/frontend/scripts/prepare-pages.mjs`
- `roadeo/frontend/README.md`

Related local runtime files:

- `compose.yaml`
- `roadeo/frontend/Dockerfile`
- `roadeo/frontend/docker/nginx.conf`
- `roadeo/docs/FRONTEND_DOCKER.md`

## Out Of Scope For Now

These should be added later, not now:

- backend CI jobs
- Docker image build and publish
- Postgres service containers
- database migration validation
- backend deployment jobs
- integration tests that require server-side services

When backend and database work begin, extend the pipeline instead of overloading this frontend-only setup.
