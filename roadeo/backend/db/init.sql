-- Roadeo Database Schema
-- Run order: tables first (respecting FK dependencies), then indexes

BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  account_status TEXT NOT NULL DEFAULT 'active',
  account_status_reason TEXT NOT NULL DEFAULT '',
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_users_role CHECK (role IN ('renter', 'rentee', 'admin')),
  CONSTRAINT chk_users_account_status CHECK (account_status IN ('active', 'suspended'))
);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS account_status_reason TEXT NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_users_account_status'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT chk_users_account_status
      CHECK (account_status IN ('active', 'suspended'));
  END IF;
END $$;

-- 2. User profiles (extends users with location + verification)
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  avatar_url TEXT,
  bio TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT 'Calgary, AB',
  email_verified BOOLEAN NOT NULL DEFAULT true,
  phone_verified BOOLEAN NOT NULL DEFAULT false,
  id_verified BOOLEAN NOT NULL DEFAULT false,
  rating_avg NUMERIC(3,2) NOT NULL DEFAULT 0.00,
  rating_count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- [STUDENT FEATURE] Stores verified UofC student email and verification status
  student_email TEXT,
  student_verified BOOLEAN NOT NULL DEFAULT FALSE,
  student_verified_at TIMESTAMPTZ,

  CONSTRAINT chk_profile_rating CHECK (rating_avg >= 0 AND rating_avg <= 5),
  CONSTRAINT chk_profile_rating_count CHECK (rating_count >= 0)
);

-- 3. User preferences (rentee + owner settings)
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  active_mode TEXT NOT NULL DEFAULT 'rentee',
  notifications_enabled BOOLEAN NOT NULL DEFAULT true,

  -- Rentee preferences
  rentee_default_driver_mode TEXT NOT NULL DEFAULT 'without',
  rentee_preferred_travel_zone TEXT NOT NULL DEFAULT 'province',
  rentee_typical_daily_distance_band TEXT NOT NULL DEFAULT '100_250',

  -- Owner preferences
  owner_enabled BOOLEAN NOT NULL DEFAULT false,
  owner_default_travel_zone_allowed TEXT NOT NULL DEFAULT 'province',
  owner_default_daily_km_included INT NOT NULL DEFAULT 200,
  owner_extra_km_fee_default TEXT NOT NULL DEFAULT '',
  owner_with_driver_offering BOOLEAN NOT NULL DEFAULT false,
  owner_default_driver_rate TEXT NOT NULL DEFAULT '',

  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_prefs_mode CHECK (active_mode IN ('rentee', 'owner')),
  CONSTRAINT chk_prefs_driver CHECK (rentee_default_driver_mode IN ('with', 'without')),
  CONSTRAINT chk_prefs_zone CHECK (rentee_preferred_travel_zone IN ('city', 'province', 'cross-province')),
  CONSTRAINT chk_prefs_distance CHECK (rentee_typical_daily_distance_band IN ('under_100', '100_250', '250_plus')),
  CONSTRAINT chk_prefs_owner_zone CHECK (owner_default_travel_zone_allowed IN ('city', 'province', 'canada'))
);

-- 4. Cars
CREATE TABLE IF NOT EXISTS cars (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  owner_name_snapshot TEXT NOT NULL,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  year INT NOT NULL,
  image_url TEXT NOT NULL,
  image_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  price_per_day NUMERIC(10,2) NOT NULL,
  location TEXT NOT NULL,
  city TEXT NOT NULL,
  transmission TEXT NOT NULL,
  fuel_type TEXT NOT NULL,
  seats INT NOT NULL,
  driver_option TEXT,
  cargo_volume_l INT NOT NULL DEFAULT 0,
  trunk_depth_cm INT NOT NULL DEFAULT 0,
  trunk_width_cm INT NOT NULL DEFAULT 0,
  trunk_height_cm INT NOT NULL DEFAULT 0,
  seats_fold_flat BOOLEAN NOT NULL DEFAULT false,
  description TEXT NOT NULL,
  available BOOLEAN NOT NULL DEFAULT true,
  admin_status TEXT NOT NULL DEFAULT 'approved',
  admin_status_reason TEXT NOT NULL DEFAULT '',
  featured_by_admin BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_cars_year CHECK (year >= 1990 AND year <= 2030),
  CONSTRAINT chk_cars_price CHECK (price_per_day > 0),
  CONSTRAINT chk_cars_seats CHECK (seats >= 1 AND seats <= 12),
  CONSTRAINT chk_cars_transmission CHECK (transmission IN ('automatic', 'manual')),
  CONSTRAINT chk_cars_fuel CHECK (fuel_type IN ('petrol', 'diesel', 'electric', 'hybrid')),
  CONSTRAINT chk_cars_admin_status CHECK (admin_status IN ('approved', 'review', 'hidden'))
);

ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS admin_status TEXT NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS admin_status_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS featured_by_admin BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_cars_admin_status'
  ) THEN
    ALTER TABLE cars
      ADD CONSTRAINT chk_cars_admin_status
      CHECK (admin_status IN ('approved', 'review', 'hidden'));
  END IF;
END $$;

-- 5. Bookings
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  car_id TEXT NOT NULL REFERENCES cars(id),
  rentee_id TEXT NOT NULL REFERENCES users(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  rentee_name_snapshot TEXT,
  rentee_email_snapshot TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_price NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_bookings_dates CHECK (end_date > start_date),
  CONSTRAINT chk_bookings_not_self CHECK (owner_id <> rentee_id),
  CONSTRAINT chk_bookings_status CHECK (status IN ('pending', 'approved', 'rejected', 'completed', 'cancelled')),
  CONSTRAINT chk_bookings_price CHECK (total_price >= 0)
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'bookings'
      AND column_name IN ('start_date', 'end_date')
      AND data_type <> 'date'
  ) THEN
    ALTER TABLE bookings
      ALTER COLUMN start_date TYPE DATE USING start_date::date,
      ALTER COLUMN end_date TYPE DATE USING end_date::date;
  END IF;
END $$;

-- 6. Reviews
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  reviewer_id TEXT NOT NULL REFERENCES users(id),
  reviewed_user_id TEXT NOT NULL REFERENCES users(id),
  car_id TEXT NOT NULL REFERENCES cars(id),
  rating INT NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_reviews_rating CHECK (rating >= 1 AND rating <= 5),
  CONSTRAINT chk_reviews_not_self CHECK (reviewer_id <> reviewed_user_id),
  CONSTRAINT uq_reviews_booking_reviewer UNIQUE (booking_id, reviewer_id)
);

-- 8. Conversations
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  car_id TEXT REFERENCES cars(id),
  renter_id TEXT NOT NULL REFERENCES users(id),
  rentee_id TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uq_convo_participants UNIQUE (car_id, renter_id, rentee_id)
);

-- 9. Messages
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id),
  receiver_id TEXT NOT NULL REFERENCES users(id),
  sender_role TEXT NOT NULL,
  sender_name_snapshot TEXT,
  receiver_name_snapshot TEXT,
  booking_id TEXT REFERENCES bookings(id),
  car_id TEXT REFERENCES cars(id),
  content TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_msgs_role CHECK (sender_role IN ('renter', 'rentee'))
);

-- [STUDENT FEATURE] One-time email verification tokens for UofC student discount
CREATE TABLE IF NOT EXISTS student_verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for query performance
CREATE INDEX IF NOT EXISTS idx_cars_owner ON cars(owner_id);
CREATE INDEX IF NOT EXISTS idx_cars_city_avail ON cars(city, available);
CREATE INDEX IF NOT EXISTS idx_cars_price ON cars(available, price_per_day);
CREATE INDEX IF NOT EXISTS idx_bookings_owner ON bookings(owner_id, status, start_date);
CREATE INDEX IF NOT EXISTS idx_bookings_rentee ON bookings(rentee_id, status, start_date);
CREATE INDEX IF NOT EXISTS idx_bookings_car ON bookings(car_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ex_bookings_approved_no_overlap'
  ) THEN
    ALTER TABLE bookings
      ADD CONSTRAINT ex_bookings_approved_no_overlap
      EXCLUDE USING gist (
        car_id WITH =,
        daterange(start_date, end_date, '[)') WITH &&
      )
      WHERE (status = 'approved');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reviews_car ON reviews(car_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewed_user ON reviews(reviewed_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewer ON reviews(reviewer_id);
CREATE INDEX IF NOT EXISTS idx_msgs_convo ON messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_msgs_unread ON messages(receiver_id, read, created_at);
CREATE INDEX IF NOT EXISTS idx_convos_renter ON conversations(renter_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_convos_rentee ON conversations(rentee_id, updated_at DESC);

WITH ranked_null_car_conversations AS (
  SELECT
    id,
    renter_id,
    rentee_id,
    created_at,
    updated_at,
    row_number() OVER (
      PARTITION BY renter_id, rentee_id
      ORDER BY created_at ASC, id ASC
    ) AS conversation_rank,
    first_value(id) OVER (
      PARTITION BY renter_id, rentee_id
      ORDER BY created_at ASC, id ASC
    ) AS keep_id
  FROM conversations
  WHERE car_id IS NULL
),
duplicate_null_car_conversations AS (
  SELECT id, keep_id
  FROM ranked_null_car_conversations
  WHERE conversation_rank > 1
),
repoint_messages AS (
  UPDATE messages
  SET conversation_id = duplicate_null_car_conversations.keep_id
  FROM duplicate_null_car_conversations
  WHERE messages.conversation_id = duplicate_null_car_conversations.id
  RETURNING duplicate_null_car_conversations.keep_id
),
merged_timestamps AS (
  SELECT keep_id, MAX(updated_at) AS merged_updated_at
  FROM ranked_null_car_conversations
  GROUP BY keep_id
),
refresh_kept_conversations AS (
  UPDATE conversations
  SET updated_at = GREATEST(conversations.updated_at, merged_timestamps.merged_updated_at)
  FROM merged_timestamps
  WHERE conversations.id = merged_timestamps.keep_id
  RETURNING conversations.id
)
DELETE FROM conversations
USING duplicate_null_car_conversations
WHERE conversations.id = duplicate_null_car_conversations.id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_convo_null_car_participants
  ON conversations(renter_id, rentee_id)
  WHERE car_id IS NULL;

COMMIT;
