# Docker Run Guide

This guide explains how to run the full Roadeo app with Docker, how to seed demo data, how to reset the database, and how to clean everything up when you are done.

## What This Starts

The root [`compose.yaml`](../../compose.yaml) starts three services:

- `postgres` on port `5432`
- `backend` on port `4000`
- `frontend` on port `4173`

Open the app at:

- Frontend: `http://localhost:4173`
- Backend health: `http://localhost:4173/api/health`

## Prerequisites

- Docker Desktop installed and running
- Port `4173` available for the frontend
- Port `4000` available for the backend
- Port `5432` available for PostgreSQL

## Shell Compatibility

This guide includes commands for:

- PowerShell on Windows
- Command Prompt (`cmd`) on Windows
- macOS Terminal

Most `docker compose` commands are identical across all three shells.

The main differences are:

- how you `cd` into the repo
- how you query HTTP endpoints from the terminal
- Windows path format versus macOS path format

## Important Repo Paths

- Run Docker commands from the repository root:
  `D:\Project\seng513-202601-pg-36`
- Backend seed file:
  [`seed.sql`](../backend/db/seed.sql)
- Backend DB scripts:
  [`package.json`](../backend/package.json)

## Quick Start

From the repository root:

```powershell
cd D:\Project\seng513-202601-pg-36
docker compose up -d --build
docker compose ps
```

```cmd
cd /d D:\Project\seng513-202601-pg-36
docker compose up -d --build
docker compose ps
```

```bash
cd /path/to/seng513-202601-pg-36
docker compose up -d --build
docker compose ps
```

If all containers are healthy, open:

```text
http://localhost:4173
```

## Recommended Clean Demo Setup

If you want the app in a known demo state with sample cars, bookings, and conversations, run a full database reset after the containers are up:

```text
docker compose exec backend npm run db:reset
```

What `db:reset` does:

- Drops existing tables
- Recreates the schema
- Seeds the demo dataset

This is the safest command when you want a predictable testing environment.

## Seed Demo Data Without Dropping Tables

If the schema already exists and you only want to insert the sample dataset:

```text
docker compose exec backend npm run db:seed
```

Use this when:

- Tables already exist
- You do not want to drop the whole database first

Do not use `db:seed` on a completely missing schema. If the tables do not exist yet, run:

```text
docker compose exec backend npm run db:migrate
docker compose exec backend npm run db:seed
```

## What the Seed Includes

After a successful reset/seed, the demo database should contain:

- `17` users
- `17` user profiles
- `16` cars
- `6` bookings
- `3` conversations
- `9` messages

All seeded user passwords are:

```text
password123
```

Useful seeded accounts:

- Rentee account: `alex@example.com`
- Owner account: `sarah@example.com`
- Admin account: `admin@roadeo.ca`

## Verify the App Is Working

Check container status:

```text
docker compose ps
```

Check backend health:

```powershell
Invoke-RestMethod http://localhost:4173/api/health
```

```cmd
curl http://localhost:4173/api/health
```

```bash
curl http://localhost:4173/api/health
```

Check that inventory exists:

```powershell
Invoke-RestMethod http://localhost:4173/api/inventory
```

```cmd
curl http://localhost:4173/api/inventory
```

```bash
curl http://localhost:4173/api/inventory
```

If seeding worked, `totalAvailable` should be `16`.

## First Pages To Open

After startup:

- Home page: `http://localhost:4173/`
- Login page: `http://localhost:4173/login`

If you reset to the demo dataset, log in with:

```text
alex@example.com
password123
```

## Common Commands

These commands are the same in PowerShell, `cmd`, and macOS Terminal.

Start the stack:

```text
docker compose up -d
```

Rebuild and start the stack:

```text
docker compose up -d --build
```

See running containers:

```text
docker compose ps
```

See backend logs:

```text
docker compose logs backend
```

See frontend logs:

```text
docker compose logs frontend
```

See database logs:

```text
docker compose logs postgres
```

## Stop the App

Stop and remove the running containers, but keep the database volume:

```text
docker compose down
```

Use this when:

- You are done testing for now
- You want to keep the current database state

## Remove Everything Including Database Data

Stop containers and delete the Docker volume too:

```text
docker compose down -v
```

Use this when:

- You want a full wipe
- You want the next run to start from a fresh PostgreSQL volume

After `down -v`, you will need to seed again if you want demo data:

```text
docker compose up -d --build
docker compose exec backend npm run db:reset
```

## If No Cars Show Up

If the app opens but the browse page is empty, the most likely cause is that the current database volume is not seeded.

Run:

```text
docker compose exec backend npm run db:reset
```

Then refresh the app and log in again.

## If Login Looks Broken After a Reset

If you had an old browser session before reseeding, clear the stale session by:

- signing out in the app, or
- hard refreshing the page, or
- opening the app in a private/incognito window

Then log in again with a seeded account.

## If Containers Fail To Start

Check the container list:

```text
docker compose ps
```

Then inspect logs:

```text
docker compose logs backend
docker compose logs frontend
docker compose logs postgres
```

If the volume is in a bad or unexpected state, do a full reset:

```text
docker compose down -v
docker compose up -d --build
docker compose exec backend npm run db:reset
```

## Full Clean Workflow

If you want the exact clean workflow for demo testing from scratch:

```text
docker compose down -v
docker compose up -d --build
docker compose exec backend npm run db:reset
docker compose ps
```

Then open:

```text
http://localhost:4173/login
```

And sign in with:

```text
alex@example.com
password123
```
