# Roadeo Database Schema and Seeding

> **Note:** This schema reflects the current state of the project as of the schema milestone. Some features (e.g., file uploads, real-time messaging via WebSocket) are still in active development, and the schema may be extended before the final project submission.

## Overview

Roadeo uses **PostgreSQL 16** as its primary database. The schema consists of 7 tables supporting user management, car listings, bookings, and messaging.

### Tables

| Table | Purpose | Key Relationships |
|---|---|---|
| `users` | User accounts with email, password hash, role | - |
| `user_profiles` | Extended profile (location, verification, ratings) | FK to `users` (1:1) |
| `user_preferences` | Rentee and owner preference settings | FK to `users` (1:1) |
| `cars` | Vehicle listings with specs, images, pricing | FK to `users` (owner) |
| `bookings` | Rental reservations with status tracking | FK to `cars`, `users` (rentee + owner) |
| `conversations` | Messaging threads between users about a car | FK to `cars`, `users` (renter + rentee) |
| `messages` | Individual messages within conversations | FK to `conversations`, `users`, `bookings`, `cars` |

### Entity Relationships

```
users 1──1 user_profiles
users 1──1 user_preferences
users 1──* cars (as owner)
users 1──* bookings (as rentee or owner)
users 1──* conversations (as renter or rentee)
cars  1──* bookings
cars  1──* conversations
conversations 1──* messages
```

### Constraints and Validation

- **Role enforcement**: Users must be `renter`, `rentee`, or `admin`
- **Self-booking prevention**: `owner_id <> rentee_id` on bookings
- **Date validation**: `end_date > start_date` on bookings
- **Price bounds**: `price_per_day > 0`, `total_price >= 0`
- **Rating bounds**: `0 <= rating_avg <= 5`
- **Seat limits**: `1 <= seats <= 12`
- **Year range**: `1990 <= year <= 2030`
- **Conversation uniqueness**: `UNIQUE(car_id, renter_id, rentee_id)`
- **Booking status**: Must be one of `pending`, `approved`, `rejected`, `completed`, `cancelled`

### Indexes (10 total)

Performance indexes on foreign keys, search filters (city + availability, price), booking lookups (by owner/rentee/car), message retrieval (by conversation, unread), and conversation ordering.

---

## Files

| File | Description |
|---|---|
| `init.sql` | Full schema DDL — tables, constraints, and indexes |
| `seed.sql` | Sample data for development and testing |

---

## Setup Instructions

### Prerequisites

- **Docker** and **Docker Compose** installed
- **Node.js 20+** and **npm** installed
- Git clone of this repository

### Option A: Docker Compose (Recommended)

This is the simplest approach. Docker Compose starts PostgreSQL, runs the schema, and seeds data automatically.

```bash
# 1. Clone the repository
git clone https://csgit.ucalgary.ca/smwahid.chowdhury1/seng513-202601-pg-36.git
cd seng513-202601-pg-36

# 2. Start PostgreSQL
docker compose up -d postgres

# 3. Wait for healthy status (~5 seconds)
docker compose ps
# Should show: postgres ... Up (healthy)

# 4. Navigate to backend and install dependencies
cd roadeo/backend
npm install

# 5. Create .env from template
cp .env.example .env
# Default values work with Docker Compose — no edits needed

# 6. Run the schema migration
npm run db:migrate

# 7. Seed the database
npm run db:seed

# 8. Verify: connect to the database and check tables
docker exec -it seng513-202601-pg-36-postgres-1 psql -U roadeo_user -d roadeo

# Inside psql, run:
\dt                    -- List all 7 tables
SELECT count(*) FROM users;          -- 17 users
SELECT count(*) FROM cars;           -- 16 cars
SELECT count(*) FROM bookings;       -- 6 bookings
SELECT count(*) FROM conversations;  -- 3 conversations
SELECT count(*) FROM messages;       -- 9 messages
\q                     -- Exit psql
```

### Option B: Existing PostgreSQL Instance

If you already have PostgreSQL running locally:

```bash
# 1. Create database and user
psql -U postgres -c "CREATE USER roadeo_user WITH PASSWORD 'roadeo_pass';"
psql -U postgres -c "CREATE DATABASE roadeo OWNER roadeo_user;"

# 2. Run schema directly
psql -U roadeo_user -d roadeo -f roadeo/backend/db/init.sql

# 3. Seed data
psql -U roadeo_user -d roadeo -f roadeo/backend/db/seed.sql

# 4. Verify
psql -U roadeo_user -d roadeo -c "\dt"
```

### Resetting the Database

To drop all tables and re-create from scratch:

```bash
cd roadeo/backend
npm run db:reset
```

This runs `db:migrate --force` (drops all tables) followed by `db:seed`.

---

## Seed Data Summary

The seed script populates the database with realistic Alberta-based sample data:

| Table | Count | Notes |
|---|---|---|
| `users` | 17 | 2 primary users, 14 car owners, 1 admin |
| `user_profiles` | 17 | Locations across Calgary, Edmonton, Banff, Canmore, etc. |
| `user_preferences` | 2 | Preferences for the 2 primary users |
| `cars` | 16 | Diverse vehicles (sedans, SUVs, trucks, EVs, minivans) |
| `bookings` | 6 | Mix of statuses: approved, pending, completed, rejected |
| `conversations` | 3 | Messaging threads between renters and rentees |
| `messages` | 9 | Realistic conversation content |

All seed user passwords are `password123` (bcrypt-hashed, 12 salt rounds).

---

## Technology Stack

| Component | Version | Purpose |
|---|---|---|
| PostgreSQL | 16 (Alpine) | Relational database |
| Drizzle ORM | 0.30 | Type-safe query builder (Node.js) |
| Docker Compose | - | Container orchestration |
| Node.js | 20+ | Migration and seed script runtime |
