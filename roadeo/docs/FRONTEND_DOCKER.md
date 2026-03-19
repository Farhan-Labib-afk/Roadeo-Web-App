# Frontend Docker Setup

This document describes the current Docker setup for the frontend in `roadeo/frontend`.

## Scope

- frontend only
- static Vite build served by Nginx
- no backend container
- no Postgres container

That separation is intentional. Docker is included for the current frontend runtime only. Backend and database containers should be added later when those parts of the system exist.

For the explicit handoff note and rationale, see `docs/CONTAINER_SCOPE_AND_HANDOFF.md`.

## Files

- `compose.yaml`
- `roadeo/frontend/Dockerfile`
- `roadeo/frontend/.dockerignore`
- `roadeo/frontend/docker/nginx.conf`

## How It Works

The Docker image is multi-stage:

1. a Node `20` builder installs dependencies and runs `npm run build`
2. an unprivileged Nginx runtime serves the built `dist/` output

Nginx is configured for SPA routing, so direct deep links such as `/owner` or `/rentee/dashboard` resolve back to `index.html`.

## Local Usage

From the repo root:

```bash
docker compose build frontend
docker compose up frontend
```

Default URL:

```text
http://localhost:4173
```

To stop it:

```bash
docker compose down
```

## Configurable Variables

Optional environment variables:

- `FRONTEND_PORT`
  default: `4173`
- `VITE_BASE_PATH`
  default: `/`

Example in PowerShell:

```bash
$env:FRONTEND_PORT="8080"
$env:VITE_BASE_PATH="/preview-base/"
docker compose up --build frontend
```

Use `VITE_BASE_PATH` only when you intentionally need the frontend to build for a non-root path.

## Verification

Recommended local checks:

```bash
npm run lint
npm run test
npm run build
docker compose build frontend
docker compose up frontend
```

Then verify:

- `/`
- `/owner`
- `/login`
- `/rentee/dashboard`

## Out Of Scope For Now

- Docker image build/publish in GitLab CI
- backend containers
- Postgres containers
- containerized integration tests

Those are intentionally deferred. See `docs/CONTAINER_SCOPE_AND_HANDOFF.md` for the reasoning and the recommended next steps when backend work begins.
