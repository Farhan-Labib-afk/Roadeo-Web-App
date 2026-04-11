# Roadeo

Roadeo is a peer-to-peer car rental marketplace built for SENG 513. It lets renters discover vehicles nearby, send booking requests, coordinate with owners through in-app messaging, and use cargo-fit tools to find cars that match real luggage and moving needs.

The project has three meaningful product roles:

- `Rentee` for trip search, booking, messaging, reviews, and saved trip preferences
- `Renter` for listing management, booking approvals, messaging, and earnings
- `Admin` for trust operations, listing moderation, account controls, and platform oversight

## Core Features

- Shared authentication entry point with role-based workspaces
- Public inventory search with city, dates, driver, cargo, price, and trip-rule filters
- AI-assisted cargo mapping that converts plain-language hauling needs into real search filters
- Owner listing creation and management
- Booking request and approval flow
- Messaging between renter and owner
- Ratings, reviews, and public profiles
- Admin moderation and trust dashboard
- Offline/reconnect handling with draft restore on key renter and owner flows
- Docker Compose setup for the full local stack

## Tech Stack

- Frontend: React 18, TypeScript, Vite, Tailwind CSS, Radix UI, React Router, React Query, GSAP
- Backend: Node.js, Express, TypeScript, Drizzle ORM, Zod, JWT
- Database: PostgreSQL 16
- Infra: Docker Compose

## Repository Layout

```text
.
+-- roadeo/
¦   +-- backend/
¦   +-- frontend/
+-- compose.yaml
+-- README.md
```

## Running The Project

### Option 1: Docker Compose

From the repository root:

```bash
docker compose up -d --build
```

App URLs:

- Frontend: [http://localhost:4173](http://localhost:4173)
- Backend API: [http://localhost:4000](http://localhost:4000)
- Health check: [http://localhost:4000/api/health](http://localhost:4000/api/health)

To reset the database and seeded demo state:

```bash
docker compose down -v
docker compose up -d --build
```

### Option 2: Run Frontend And Backend Separately

Backend:

```bash
cd roadeo/backend
npm install
npm run typecheck
npm run test
npm run build
npm run dev
```

Frontend:

```bash
cd roadeo/frontend
npm install
npm run lint
npm run test
npm run build
npm run dev
```

## Environment Notes

- Docker Compose reads variables from the root `.env`
- Backend-only local runs use `roadeo/backend/.env`
- See [roadeo/backend/.env.example](roadeo/backend/.env.example) for backend variable names
- `LLM_API_KEY` and `LLM_MODEL` enable AI-backed cargo interpretation and vehicle estimation
- If LLM variables are missing, the cargo features fall back to rule-based heuristics
- SMTP is optional; if not configured, email sending is skipped safely

## Demo Accounts

Use the shared login page at [http://localhost:4173/login](http://localhost:4173/login).

- Renter / rentee: `alex@example.com` / `password123`
- Owner / renter: `sarah@example.com` / `password123`
- Admin: `admin@roadeo.ca` / `password123`
- Admin backup: `ops@roadeo.ca` / `password123`
- Admin backup: `moderation@roadeo.ca` / `password123`

Owner note:

- click `List a car` on the login page before signing in as the owner account

## Test Commands

Frontend:

```bash
cd roadeo/frontend
npm run lint
npm run test
npm run build
```

Backend:

```bash
cd roadeo/backend
npm run typecheck
npm run test
npm run build
```

## Team

- M Munem Morshed
- S M Wahid Chowdhury
- Himel Paul
- Farhan Labib
- Labib Ahmed
- Sadman Shahriar Snigdho
