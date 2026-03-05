# Postgres Schema Note (Planned)

This frontend currently seeds and reads mock data from `localStorage` using compatibility keys from the reference app:

- `roadeo_users`
- `roadeo_user`
- `roadeo_cars`
- `roadeo_bookings`
- `roadeo_messages`

The target backend should map these contracts to normalized Postgres tables.

## Proposed Tables

### `users`

- `id text primary key`
- `email text unique not null`
- `name text not null`
- `role text not null check (role in ('renter', 'rentee'))`
- `phone text`
- `created_at timestamptz not null default now()`

### `cars`

- `id text primary key`
- `owner_id text not null references users(id)`
- `owner_name text not null`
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

### `bookings`

- `id text primary key`
- `car_id text not null references cars(id)`
- `rentee_id text not null references users(id)`
- `owner_id text not null references users(id)`
- `start_date timestamptz not null`
- `end_date timestamptz not null`
- `total_price numeric(10,2) not null`
- `status text not null check (status in ('pending', 'approved', 'rejected', 'completed', 'cancelled'))`
- `message text`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

### `messages`

- `id text primary key`
- `conversation_id text not null`
- `sender_id text not null references users(id)`
- `receiver_id text not null references users(id)`
- `sender_role text not null check (sender_role in ('renter', 'rentee'))`
- `booking_id text references bookings(id)`
- `car_id text references cars(id)`
- `content text not null`
- `read boolean not null default false`
- `created_at timestamptz not null default now()`

## Session Handling

`roadeo_user` is the active session snapshot in frontend storage. In Postgres-backed mode, this should be replaced by authenticated session/JWT handling rather than a dedicated table.

## Migration Guidance

1. Keep field names and value domains aligned with `src/app/types.ts`.
2. Preserve existing id values (`user_1`, `car_1`, etc.) during early migration tests.
3. Move JSON-style arrays (`features`, `imageUrls`) to `jsonb`.
4. Introduce SQL constraints first; add indexes (for `owner_id`, `rentee_id`, `conversation_id`) once query patterns are confirmed.
