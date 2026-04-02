# Postgres Schema Planning Note

This note is a backend planning guide for the current frontend build. It is based on the data contracts already present in this repo and is meant to help later Postgres and API work without forcing a full backend redesign up front.

## Current Source Of Truth

The current app is no longer frontend-mock-driven:

- auth, profile, owner listings, bookings, inventory reads, and messaging now use backend API flows in shipped runtime paths
- the legacy frontend `mockData.ts` runtime has been removed
- the frontend still caches session data locally under:

- `roadeo_auth_token`
- `roadeo_token`
- `roadeo_user`

Legacy browser keys that may still appear in historical notes or tests, but are no longer runtime source-of-truth data:

- `roadeo_users`
- `roadeo_cars`
- `roadeo_bookings`
- `roadeo_messages`
- `roadeo_profile_meta`
- `roadeo_profile_preferences`

The main runtime files that define or consume current contracts are:

- `src/app/types.ts`
- `src/app/context/AuthContext.tsx`
- `src/app/services/profileService.ts`
- `src/app/services/carInventoryService.ts`
- `src/app/services/bookingService.ts`
- `src/app/services/messagingService.ts`

## Design Principles

- Keep the first backend version structurally close to the frontend types.
- Preserve string IDs for the first migration pass to reduce client churn.
- Store durable domain data in Postgres and move browser session state out of `localStorage`.
- Avoid over-normalizing early when arrays or snapshots match current app behavior better.
- Keep derived search and inbox values out of base tables unless query cost later proves otherwise.

## Domain Summary

The frontend currently models:

- users
- profile metadata
- profile preferences
- car listings
- bookings / trip requests
- messages
- derived conversations
- derived inventory traits for search

Not everything above needs its own table on day one.

## Proposed Tables

### `users`

Backs the `User` type and most auth/profile flows.

- `id text primary key`
- `email text unique not null`
- `password_hash text not null`
- `name text not null`
- `role text not null check (role in ('renter', 'rentee'))`
- `phone text`
- `created_at timestamptz not null default now()`

### `user_profile_meta`

Backs the extra profile fields currently stored outside the base user record.

- `user_id text primary key references users(id) on delete cascade`
- `location text not null`
- `email_verified boolean not null default true`
- `phone_verified boolean not null default false`
- `id_verified boolean not null default false`
- `updated_at timestamptz not null default now()`

### `user_preferences`

Backs the owner/rentee preference settings currently handled by `profileService.ts`.

- `user_id text primary key references users(id) on delete cascade`
- `active_mode text not null check (active_mode in ('rentee', 'owner'))`
- `notifications_enabled boolean not null default true`
- `rentee_default_driver_mode text not null check (rentee_default_driver_mode in ('with', 'without'))`
- `rentee_preferred_travel_zone text not null check (rentee_preferred_travel_zone in ('city', 'province', 'cross-province'))`
- `rentee_typical_daily_distance_band text not null check (rentee_typical_daily_distance_band in ('under_100', '100_250', '250_plus'))`
- `owner_enabled boolean not null default false`
- `owner_default_travel_zone_allowed text not null check (owner_default_travel_zone_allowed in ('city', 'province', 'canada'))`
- `owner_default_daily_km_included int not null`
- `owner_extra_km_fee_default text not null default ''`
- `owner_with_driver_offering boolean not null default false`
- `owner_default_driver_rate text not null default ''`
- `updated_at timestamptz not null default now()`

### `cars`

Backs the `Car` type and the owner listing flow.

- `id text primary key`
- `owner_id text not null references users(id)`
- `owner_name_snapshot text not null`
- `make text not null`
- `model text not null`
- `year int not null`
- `image_url text not null`
- `image_urls jsonb not null default '[]'::jsonb`
- `price_per_day numeric(10,2) not null`
- `location text not null`
- `city text not null`
- `transmission text not null check (transmission in ('automatic', 'manual'))`
- `fuel_type text not null check (fuel_type in ('petrol', 'diesel', 'electric', 'hybrid'))`
- `seats int not null`
- `driver_option text check (driver_option in ('with', 'without', 'both'))`
- `cargo_volume_l int not null`
- `trunk_depth_cm int not null`
- `trunk_width_cm int not null`
- `trunk_height_cm int not null`
- `seats_fold_flat boolean not null`
- `description text not null`
- `available boolean not null default true`
- `features jsonb not null default '[]'::jsonb`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

### `bookings`

Backs the `Booking` type and trip-request workflow.

- `id text primary key`
- `car_id text not null references cars(id)`
- `rentee_id text not null references users(id)`
- `owner_id text not null references users(id)`
- `rentee_name_snapshot text`
- `rentee_email_snapshot text`
- `start_date timestamptz not null`
- `end_date timestamptz not null`
- `total_price numeric(10,2) not null`
- `status text not null check (status in ('pending', 'approved', 'rejected', 'completed', 'cancelled'))`
- `message text`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Recommended checks:

- `end_date > start_date`
- `owner_id <> rentee_id`

### `messages`

Backs the `Message` type directly.

- `id text primary key`
- `conversation_id text not null`
- `sender_id text not null references users(id)`
- `receiver_id text not null references users(id)`
- `sender_role text not null check (sender_role in ('renter', 'rentee'))`
- `sender_name_snapshot text`
- `receiver_name_snapshot text`
- `booking_id text references bookings(id)`
- `car_id text references cars(id)`
- `content text not null`
- `read boolean not null default false`
- `created_at timestamptz not null default now()`

### `conversations`

Recommended once inbox work moves past local derivation.

- `id text primary key`
- `car_id text references cars(id)`
- `renter_id text not null references users(id)`
- `rentee_id text not null references users(id)`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

This table is not strictly required for the first backend version because the current frontend can derive conversations from messages, but it will make inbox queries, sorting, and unread state cheaper.

## Data That Can Stay Derived

The current frontend calculates several values that do not need base-table columns immediately:

- `Conversation.lastMessage`
- `Conversation.unreadCount`
- inventory ratings and review counts
- `includedKmPerDay`
- `maxTravelZone`
- `carType`
- cargo preset matches and cargo-fit reasoning
- display badges assembled by `carInventoryService.ts`

These can be returned by the API layer as computed response fields rather than stored directly in Postgres.

## Mapping To Frontend Types

- `users` -> `User`
- `user_profile_meta` + `users` -> `UnifiedProfile`
- `user_preferences` -> `UnifiedPreferences`
- `cars` -> `Car`
- `bookings` -> `Booking`
- `messages` -> `Message`
- `conversations` + `messages` -> `Conversation`

Two current patterns are worth preserving initially:

- The frontend expects camelCase fields, so the API should translate from SQL column names.
- The frontend sometimes expects snapshot values such as `ownerName`, `renteeName`, `senderName`, and `receiverName`, so those should be preserved in API responses even if some are stored as denormalized fields.

## Recommended Indexes

Good first-pass indexes based on current reads:

- `cars(owner_id)`
- `cars(city, available)`
- `cars(available, price_per_day)`
- `bookings(owner_id, status, start_date)`
- `bookings(rentee_id, status, start_date)`
- `bookings(car_id)`
- `messages(conversation_id, created_at)`
- `messages(receiver_id, read, created_at)`
- `conversations(renter_id, updated_at desc)`
- `conversations(rentee_id, updated_at desc)`

## API Handoff Targets

The current service boundaries already suggest the first backend endpoints:

- `GET /api/me`
- `PATCH /api/me`
- `GET /api/me/preferences`
- `PATCH /api/me/preferences`
- `GET /api/me/owner-status`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/inventory`
- `GET /api/cars`
- `GET /api/cars/:id`
- `POST /api/cars`
- `PATCH /api/cars/:id`
- `DELETE /api/cars/:id`
- `GET /api/bookings`
- `POST /api/bookings`
- `PATCH /api/bookings/:id/status`
- `GET /api/conversations`
- `POST /api/conversations`
- `GET /api/conversations/:id/messages`
- `POST /api/conversations/:id/messages`
- `POST /api/conversations/:id/read`

## Suggested Rollout Order

If Postgres and Docker are added later, the least disruptive order is:

1. `users`
2. `user_profile_meta`
3. `user_preferences`
4. `cars`
5. `bookings`
6. `messages`
7. `conversations`

That order matches the frontend dependency chain reasonably well.

## Seed And Migration Notes

- Preserve current ID values for the first backend migration pass.
- Keep `features` and `imageUrls` as `jsonb` initially.
- Add `updated_at` triggers later instead of front-loading trigger work now.
- Some historical frontend seed cars pointed to owner IDs that were outside the small two-user demo set. The backend seed now carries those owner rows explicitly.
- `roadeo_auth_token` is now the canonical frontend token key, with `roadeo_token` kept only for compatibility.
- `roadeo_user` is no longer supposed to be any durable source of truth for domain data.

## Out Of Scope For The First Backend Pass

These do not need schema work yet:

- Docker orchestration details
- auth provider choice
- payments
- insurance / claims workflows
- audit logging
- analytics tables
- image storage strategy beyond storing URLs

## Open Questions For Later

- Whether `driver_option` should remain nullable or become required in all listings.
- Whether `conversation_id` should be generated server-side from `(car_id, renter_id, rentee_id)` or remain an opaque ID.
- Whether cargo-related search traits should stay computed in code or be partially materialized for faster filtering.
