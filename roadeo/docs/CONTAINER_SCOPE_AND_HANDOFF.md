# Container Scope And Handoff

This document explains the current container boundary for the project and why backend/database Docker services are not included yet.

## Current Container Scope

What exists now:

- frontend Docker image
- frontend Nginx runtime
- root `compose.yaml` with the frontend service only

What does not exist yet:

- backend service container
- Postgres container
- backend/database Docker wiring in GitLab CI

## Why Backend And Database Docker Were Not Added Yet

The current project only has a real frontend runtime to containerize.

Backend and database containers were intentionally left out because:

- there is no implemented backend service in the repo yet
- there is no active Postgres integration yet
- adding empty or placeholder services would create noise without providing a usable runtime
- fake container entries make ownership less clear for the person who will actually build backend and database support
- CI/CD should only validate things that actually exist and are part of the current delivery scope

This is a deliberate scope choice, not a missing step.

## Reasoning Behind The Current Setup

The frontend Docker setup was added now because it already has a concrete use:

- local runtime parity
- shareable containerized frontend startup
- a stable entry point for demos and environment setup

Backend and database Docker should be added when there is something real to support:

- backend app entry point
- backend dependency graph
- environment-variable contract
- migration strategy
- database initialization needs

Until those exist, a backend/database compose setup would be speculative.

## What The Next Owner Should Add

When backend work begins, the next owner should extend the current setup rather than replacing it.

Recommended additions:

1. a real backend service directory with its own Dockerfile
2. a Postgres service in `compose.yaml`
3. backend environment variables documented in a tracked doc
4. a migration/init path for the database
5. container networking between frontend, backend, and Postgres
6. optional named volumes for persistent database data

## Recommended Order

Use this order when backend and database work starts:

1. implement the backend service locally without Docker first
2. define required environment variables and startup command
3. add the backend Dockerfile
4. add the Postgres service to `compose.yaml`
5. verify backend-to-database connectivity locally
6. only then extend GitLab CI/CD with backend or container jobs

## Suggested Compose Shape Later

The future compose file will likely grow toward this shape:

- `frontend`
- `backend`
- `postgres`

Possible later additions:

- admin DB tool
- migration one-shot service
- test profile overrides

Those should be added only when the backend owner can define real requirements for them.

## CI/CD Boundary

The current GitLab pipeline stays frontend-only on purpose.

That means:

- no Docker image build/publish job yet
- no backend test/build job yet
- no Postgres service job yet
- no migration validation job yet

When backend work starts, add those in a separate change so the pipeline scope stays easy to review.

## Current Source Of Truth

For today:

- frontend runtime and Docker behavior: `docs/FRONTEND_DOCKER.md`
- frontend pipeline and deployment: `docs/FRONTEND_GITLAB_CICD.md`
- database planning only: `docs/POSTGRES_SCHEMA_NOTE.md`

## Short Handoff Summary

If you are starting backend/database work later, assume:

- frontend Docker is already complete and should stay intact
- backend/database containers were intentionally deferred
- you should add backend/database containerization only once the backend and Postgres contracts are real
