# SENG 513 - Database Schema and Seeding Script Submission
**Group**: pg-36
**Project**: Roadeo - Peer-to-Peer Car Rental Marketplace
**Date**: March 27, 2026

> **Note:** This schema reflects the current state of the project as of the schema milestone. Some features are still in active development, and the schema may be extended before the final project submission.

---

## 1. Repository Information

- **Repository**: https://csgit.ucalgary.ca/smwahid.chowdhury1/seng513-202601-pg-36
- **Tag**: `schema-milestone` on `main` branch
- **Schema file**: `roadeo/backend/db/init.sql`
- **Seed file**: `roadeo/backend/db/seed.sql`
- **Setup instructions**: `roadeo/backend/db/README.md`

---

## 2. Database Technology

- **DBMS**: PostgreSQL 16 (Alpine Docker image)
- **ORM**: Drizzle ORM 0.30 (TypeScript, used in application code)
- **Raw SQL**: Schema and seed scripts are plain SQL files — no ORM dependency needed to set up the database

---

## 3. Schema Overview

The database consists of **7 tables** with full referential integrity, CHECK constraints, and performance indexes.

### Table Definitions

#### 3.1 `users`
Core user accounts.

| Column | Type | Constraints |
|---|---|---|
| id | TEXT | PRIMARY KEY |
| email | TEXT | UNIQUE, NOT NULL |
| password_hash | TEXT | NOT NULL |
| name | TEXT | NOT NULL |
| role | TEXT | NOT NULL, CHECK IN ('renter', 'rentee', 'admin') |
| phone | TEXT | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |

#### 3.2 `user_profiles`
Extended profile data (1:1 with users).

| Column | Type | Constraints |
|---|---|---|
| user_id | TEXT | PRIMARY KEY, FK → users(id) ON DELETE CASCADE |
| avatar_url | TEXT | |
| bio | TEXT | NOT NULL, DEFAULT '' |
| location | TEXT | NOT NULL, DEFAULT 'Calgary, AB' |
| email_verified | BOOLEAN | NOT NULL, DEFAULT true |
| phone_verified | BOOLEAN | NOT NULL, DEFAULT false |
| id_verified | BOOLEAN | NOT NULL, DEFAULT false |
| rating_avg | NUMERIC(3,2) | NOT NULL, DEFAULT 0.00, CHECK 0-5 |
| rating_count | INT | NOT NULL, DEFAULT 0, CHECK >= 0 |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |

#### 3.3 `user_preferences`
User settings for rentee and owner modes (1:1 with users).

| Column | Type | Constraints |
|---|---|---|
| user_id | TEXT | PRIMARY KEY, FK → users(id) ON DELETE CASCADE |
| active_mode | TEXT | NOT NULL, CHECK IN ('rentee', 'owner') |
| notifications_enabled | BOOLEAN | NOT NULL, DEFAULT true |
| rentee_default_driver_mode | TEXT | NOT NULL, CHECK IN ('with', 'without') |
| rentee_preferred_travel_zone | TEXT | NOT NULL, CHECK IN ('city', 'province', 'cross-province') |
| rentee_typical_daily_distance_band | TEXT | NOT NULL, CHECK IN ('under_100', '100_250', '250_plus') |
| owner_enabled | BOOLEAN | NOT NULL, DEFAULT false |
| owner_default_travel_zone_allowed | TEXT | NOT NULL, CHECK IN ('city', 'province', 'canada') |
| owner_default_daily_km_included | INT | NOT NULL, DEFAULT 200 |
| owner_extra_km_fee_default | TEXT | NOT NULL, DEFAULT '' |
| owner_with_driver_offering | BOOLEAN | NOT NULL, DEFAULT false |
| owner_default_driver_rate | TEXT | NOT NULL, DEFAULT '' |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |

#### 3.4 `cars`
Vehicle listings.

| Column | Type | Constraints |
|---|---|---|
| id | TEXT | PRIMARY KEY |
| owner_id | TEXT | NOT NULL, FK → users(id) |
| owner_name_snapshot | TEXT | NOT NULL |
| make | TEXT | NOT NULL |
| model | TEXT | NOT NULL |
| year | INT | NOT NULL, CHECK 1990-2030 |
| image_url | TEXT | NOT NULL |
| image_urls | JSONB | NOT NULL, DEFAULT '[]' |
| price_per_day | NUMERIC(10,2) | NOT NULL, CHECK > 0 |
| location | TEXT | NOT NULL |
| city | TEXT | NOT NULL |
| transmission | TEXT | NOT NULL, CHECK IN ('automatic', 'manual') |
| fuel_type | TEXT | NOT NULL, CHECK IN ('petrol', 'diesel', 'electric', 'hybrid') |
| seats | INT | NOT NULL, CHECK 1-12 |
| driver_option | TEXT | |
| cargo_volume_l | INT | NOT NULL, DEFAULT 0 |
| trunk_depth_cm | INT | NOT NULL, DEFAULT 0 |
| trunk_width_cm | INT | NOT NULL, DEFAULT 0 |
| trunk_height_cm | INT | NOT NULL, DEFAULT 0 |
| seats_fold_flat | BOOLEAN | NOT NULL, DEFAULT false |
| description | TEXT | NOT NULL |
| available | BOOLEAN | NOT NULL, DEFAULT true |
| deleted_at | TIMESTAMPTZ | (soft-delete timestamp) |
| features | JSONB | NOT NULL, DEFAULT '[]' |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |

#### 3.5 `bookings`
Rental reservations with status tracking.

| Column | Type | Constraints |
|---|---|---|
| id | TEXT | PRIMARY KEY |
| car_id | TEXT | NOT NULL, FK → cars(id) |
| rentee_id | TEXT | NOT NULL, FK → users(id) |
| owner_id | TEXT | NOT NULL, FK → users(id) |
| rentee_name_snapshot | TEXT | |
| rentee_email_snapshot | TEXT | |
| start_date | TIMESTAMPTZ | NOT NULL |
| end_date | TIMESTAMPTZ | NOT NULL, CHECK > start_date |
| total_price | NUMERIC(10,2) | NOT NULL, CHECK >= 0 |
| status | TEXT | NOT NULL, CHECK IN ('pending', 'approved', 'rejected', 'completed', 'cancelled') |
| message | TEXT | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |

Additional constraint: `owner_id <> rentee_id` (prevents self-booking).

#### 3.6 `conversations`
Messaging threads between users.

| Column | Type | Constraints |
|---|---|---|
| id | TEXT | PRIMARY KEY |
| car_id | TEXT | FK → cars(id) |
| renter_id | TEXT | NOT NULL, FK → users(id) |
| rentee_id | TEXT | NOT NULL, FK → users(id) |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |

Additional constraint: `UNIQUE(car_id, renter_id, rentee_id)` — one conversation per car per pair of users.

#### 3.7 `messages`
Individual messages within conversations.

| Column | Type | Constraints |
|---|---|---|
| id | TEXT | PRIMARY KEY |
| conversation_id | TEXT | NOT NULL, FK → conversations(id) ON DELETE CASCADE |
| sender_id | TEXT | NOT NULL, FK → users(id) |
| receiver_id | TEXT | NOT NULL, FK → users(id) |
| sender_role | TEXT | NOT NULL, CHECK IN ('renter', 'rentee') |
| sender_name_snapshot | TEXT | |
| receiver_name_snapshot | TEXT | |
| booking_id | TEXT | FK → bookings(id) |
| car_id | TEXT | FK → cars(id) |
| content | TEXT | NOT NULL |
| read | BOOLEAN | NOT NULL, DEFAULT false |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |

### Indexes (10)

| Index | Columns | Purpose |
|---|---|---|
| idx_cars_owner | cars(owner_id) | Owner's listing lookup |
| idx_cars_city_avail | cars(city, available) | City search filter |
| idx_cars_price | cars(available, price_per_day) | Price-sorted search |
| idx_bookings_owner | bookings(owner_id, status, start_date) | Owner booking dashboard |
| idx_bookings_rentee | bookings(rentee_id, status, start_date) | Rentee booking history |
| idx_bookings_car | bookings(car_id) | Car availability check |
| idx_msgs_convo | messages(conversation_id, created_at) | Conversation message list |
| idx_msgs_unread | messages(receiver_id, read, created_at) | Unread message badge |
| idx_convos_renter | conversations(renter_id, updated_at DESC) | Inbox sorted by recency |
| idx_convos_rentee | conversations(rentee_id, updated_at DESC) | Inbox sorted by recency |

---

## 4. Seed Data

The seed script (`seed.sql`) populates the database with realistic Alberta-based data:

| Table | Records | Details |
|---|---|---|
| users | 17 | 2 primary users (Sarah Johnson, Alex Chen), 14 car owners across Alberta, 1 admin |
| user_profiles | 17 | Locations: Calgary, Edmonton, Banff, Canmore, Red Deer, Airdrie, Okotoks, Lethbridge |
| user_preferences | 2 | Settings for the 2 primary test users |
| cars | 16 | Diverse mix: Toyota Camry, Honda CR-V, Tesla Model 3, BMW M3, Ford F-150, Jeep Wrangler, etc. |
| bookings | 6 | States: 2 approved, 2 pending, 1 completed, 1 rejected |
| conversations | 3 | Threads between renters and rentees about specific cars |
| messages | 9 | Realistic message exchanges about booking requests |

All passwords are `password123` (bcrypt-hashed with 12 salt rounds).

---

## 5. Setup Instructions for Recreating the Database

### Prerequisites

- Docker and Docker Compose
- Node.js 20+ and npm

### Steps

```bash
# 1. Clone the repository and checkout the schema-milestone tag
git clone https://csgit.ucalgary.ca/smwahid.chowdhury1/seng513-202601-pg-36.git
cd seng513-202601-pg-36
git checkout schema-milestone

# 2. Start PostgreSQL via Docker Compose
docker compose up -d postgres

# 3. Wait for healthy status (5-10 seconds)
docker compose ps
# Expect: postgres ... Up (healthy)

# 4. Install backend dependencies
cd roadeo/backend
npm install

# 5. Set up environment
cp .env.example .env
# Default values work with Docker Compose out of the box

# 6. Run schema migration (creates all 7 tables and 10 indexes)
npm run db:migrate

# 7. Seed the database
npm run db:seed

# 8. Verify the data
docker exec -it seng513-202601-pg-36-postgres-1 psql -U roadeo_user -d roadeo

# Inside psql:
\dt                              -- Lists all 7 tables
SELECT count(*) FROM users;      -- 17
SELECT count(*) FROM cars;       -- 16
SELECT count(*) FROM bookings;   -- 6
SELECT * FROM users LIMIT 3;     -- View sample user data
\q                               -- Exit
```

### Alternative: Direct SQL (No Node.js Required)

```bash
# After starting Postgres via Docker Compose:
docker exec -i seng513-202601-pg-36-postgres-1 \
  psql -U roadeo_user -d roadeo < roadeo/backend/db/init.sql

docker exec -i seng513-202601-pg-36-postgres-1 \
  psql -U roadeo_user -d roadeo < roadeo/backend/db/seed.sql
```

### Reset

To drop everything and start fresh:
```bash
npm run db:reset
```

---

## 6. Team Members

| Name | Student ID |
|---|---|
| M Munem Morshed | 30180176 |
| S M Wahid Chowdhury | 30182020 |
| Himel Paul | 30181836 |
| Farhan Labib | 30176224 |
| Labib Ahmed | 30194888 |
| Sadman Shahriar Snigdho | 30121460 |
