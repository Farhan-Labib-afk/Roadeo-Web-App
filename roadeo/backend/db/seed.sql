-- Roadeo Seed Data
-- All passwords: password123 (bcrypt 12 rounds)
-- IDs match the former frontend seed dataset for continuity across backend cutover

BEGIN;

-- ============================================================
-- Users (password: password123 for all)
-- ============================================================
INSERT INTO users (id, email, password_hash, name, role, phone, created_at) VALUES
  ('user_1', 'sarah@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Sarah Johnson', 'renter', '+1 555-0123', '2026-01-15T10:00:00Z'),
  ('user_2', 'alex@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Alex Chen', 'rentee', '+1 555-0456', '2026-02-01T14:30:00Z'),
  ('mock_owner_1', 'michael@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Michael Brown', 'renter', '+1 555-0301', '2026-01-10T08:00:00Z'),
  ('mock_owner_2', 'emily@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Emily Davis', 'renter', '+1 555-0302', '2026-01-12T09:00:00Z'),
  ('mock_owner_3', 'david@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'David Wilson', 'renter', '+1 555-0303', '2026-01-14T10:00:00Z'),
  ('mock_owner_4', 'lisa@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Lisa Martinez', 'renter', '+1 555-0304', '2026-01-08T11:00:00Z'),
  ('mock_owner_5', 'noah@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Noah Patel', 'renter', '+1 555-0305', '2026-01-09T09:30:00Z'),
  ('mock_owner_6', 'priya@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Priya Singh', 'renter', '+1 555-0306', '2026-01-11T12:00:00Z'),
  ('mock_owner_7', 'ethan@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Ethan Clark', 'renter', '+1 555-0307', '2026-01-13T08:00:00Z'),
  ('mock_owner_8', 'olivia@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Olivia Roberts', 'renter', '+1 555-0308', '2026-01-05T14:00:00Z'),
  ('mock_owner_9', 'lucas@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Lucas Green', 'renter', '+1 555-0309', '2026-01-07T10:00:00Z'),
  ('mock_owner_10', 'maya@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Maya Thompson', 'renter', '+1 555-0310', '2026-01-06T11:30:00Z'),
  ('mock_owner_11', 'daniel@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Daniel Lee', 'renter', '+1 555-0311', '2026-01-15T09:00:00Z'),
  ('mock_owner_12', 'ava@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Ava Nguyen', 'renter', '+1 555-0312', '2026-01-04T16:00:00Z'),
  ('mock_owner_13', 'henry@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Henry Wilson', 'renter', '+1 555-0313', '2026-01-03T13:00:00Z'),
  ('mock_owner_14', 'zoe@example.com', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Zoe Carter', 'renter', '+1 555-0314', '2026-01-02T10:00:00Z'),
  ('admin_1', 'admin@roadeo.ca', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Platform Admin', 'admin', NULL, '2026-01-01T00:00:00Z'),
  ('admin_2', 'ops@roadeo.ca', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Operations Admin', 'admin', NULL, '2026-01-02T00:00:00Z'),
  ('admin_3', 'moderation@roadeo.ca', '$2a$12$LfOKjue0SzwU1/Y4MkJtzOnQBvREVDP1C0VGtLLfo6lLhmQb2qR2O', 'Moderation Admin', 'admin', NULL, '2026-01-03T00:00:00Z')
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- User profiles
-- ============================================================
INSERT INTO user_profiles (user_id, avatar_url, bio, location, email_verified, phone_verified, id_verified, rating_avg, rating_count) VALUES
  ('user_1', NULL, 'Car enthusiast and Calgary native. Happy to share my vehicles!', 'Calgary, AB', true, true, false, 4.80, 12),
  ('user_2', NULL, 'Frequent traveler exploring Alberta one rental at a time.', 'Calgary, AB', true, true, false, 4.50, 5),
  ('mock_owner_1', NULL, '', 'Calgary, AB', true, false, false, 4.60, 8),
  ('mock_owner_2', NULL, '', 'Calgary, AB', true, false, false, 4.90, 15),
  ('mock_owner_3', NULL, '', 'Calgary, AB', true, false, false, 4.30, 6),
  ('mock_owner_4', NULL, '', 'Calgary, AB', true, false, false, 4.70, 10),
  ('mock_owner_5', NULL, '', 'Calgary, AB', true, false, false, 4.40, 4),
  ('mock_owner_6', NULL, '', 'Airdrie, AB', true, false, false, 4.20, 3),
  ('mock_owner_7', NULL, '', 'Edmonton, AB', true, false, false, 4.50, 7),
  ('mock_owner_8', NULL, '', 'Canmore, AB', true, false, false, 4.85, 20),
  ('mock_owner_9', NULL, '', 'Red Deer, AB', true, false, false, 4.10, 2),
  ('mock_owner_10', NULL, '', 'Banff, AB', true, false, false, 4.60, 9),
  ('mock_owner_11', NULL, '', 'Calgary, AB', true, false, false, 4.75, 11),
  ('mock_owner_12', NULL, '', 'Calgary, AB', true, false, false, 4.55, 6),
  ('mock_owner_13', NULL, '', 'Okotoks, AB', true, false, false, 4.35, 3),
  ('mock_owner_14', NULL, '', 'Lethbridge, AB', true, false, false, 4.25, 4),
  ('admin_1', NULL, 'Platform administrator', 'Calgary, AB', true, false, false, 0.00, 0),
  ('admin_2', NULL, 'Operations administrator', 'Calgary, AB', true, false, false, 0.00, 0),
  ('admin_3', NULL, 'Moderation administrator', 'Calgary, AB', true, false, false, 0.00, 0)
ON CONFLICT (user_id) DO NOTHING;

-- ============================================================
-- User preferences
-- ============================================================
INSERT INTO user_preferences (user_id, active_mode, owner_enabled) VALUES
  ('user_1', 'owner', true),
  ('user_2', 'rentee', false)
ON CONFLICT (user_id) DO NOTHING;

-- ============================================================
-- Cars (16 Alberta seed cars carried forward from the former frontend seed dataset)
-- ============================================================
INSERT INTO cars (id, owner_id, owner_name_snapshot, make, model, year, image_url, image_urls, price_per_day, location, city, transmission, fuel_type, seats, cargo_volume_l, trunk_depth_cm, trunk_width_cm, trunk_height_cm, seats_fold_flat, description, available, features, created_at) VALUES
  ('car_1', 'user_1', 'Sarah Johnson', 'Toyota', 'Camry', 2022,
    'https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=1200&q=80',
    '["https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=1200&q=80"]',
    49, 'Downtown Calgary, Beltline', 'Calgary', 'automatic', 'petrol', 5,
    430, 92, 104, 50, false,
    'Comfortable city sedan for Calgary commutes and weekend trips across Alberta.',
    true, '["Bluetooth", "Backup Camera", "USB Charging", "Air Conditioning"]', '2026-02-10T08:00:00Z'),

  ('car_2', 'user_1', 'Sarah Johnson', 'Honda', 'CR-V', 2023,
    'https://images.unsplash.com/photo-1645099383164-319a0925f8bc?q=80&w=1170&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1645099383164-319a0925f8bc?q=80&w=1170&auto=format&fit=crop"]',
    68, 'Kensington, Calgary', 'Calgary', 'automatic', 'hybrid', 5,
    560, 102, 118, 58, true,
    'Balanced SUV for city driving, Banff day trips, and family routes.',
    true, '["All-Wheel Drive", "Apple CarPlay", "Heated Seats", "Sunroof", "Parking Sensors"]', '2026-02-15T10:30:00Z'),

  ('car_3', 'mock_owner_1', 'Michael Brown', 'Volkswagen', 'Golf', 2021,
    'https://images.unsplash.com/photo-1571388429034-9ce53dbf0047?q=80&w=1170&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1571388429034-9ce53dbf0047?q=80&w=1170&auto=format&fit=crop"]',
    44, '17th Ave SW, Calgary', 'Calgary', 'manual', 'petrol', 5,
    380, 82, 98, 46, true,
    'Compact hatchback ideal for inner-city Calgary routes and quick errands.',
    true, '["Bluetooth", "USB Charging", "Sport Mode"]', '2026-01-20T14:00:00Z'),

  ('car_4', 'mock_owner_2', 'Emily Davis', 'Tesla', 'Model 3', 2024,
    'https://images.unsplash.com/photo-1560958089-b8a1929cea89?q=80&w=1171&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1560958089-b8a1929cea89?q=80&w=1171&auto=format&fit=crop"]',
    92, 'East Village, Calgary', 'Calgary', 'automatic', 'electric', 5,
    542, 95, 110, 50, true,
    'Premium EV with smooth acceleration and ideal range for Alberta highways.',
    true, '["Autopilot", "Premium Sound", "Glass Roof", "Fast Charging", "Mobile App Control"]', '2026-02-05T12:00:00Z'),

  ('car_5', 'mock_owner_3', 'David Wilson', 'BMW', 'M3', 2023,
    'https://images.unsplash.com/photo-1616455263449-0bd3aac04029?q=80&w=687&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1616455263449-0bd3aac04029?q=80&w=687&auto=format&fit=crop"]',
    128, 'Mission, Calgary', 'Calgary', 'automatic', 'petrol', 4,
    480, 90, 104, 48, false,
    'High-performance sports sedan built for spirited drives and premium comfort.',
    true, '["Sport Suspension", "Premium Leather", "M Sport Package", "Harman Kardon Audio"]', '2026-02-12T16:00:00Z'),

  ('car_6', 'mock_owner_4', 'Lisa Martinez', 'Chrysler', 'Pacifica', 2022,
    'https://images.unsplash.com/photo-1698095421420-1f928d67e0a5?q=80&w=687&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1698095421420-1f928d67e0a5?q=80&w=687&auto=format&fit=crop"]',
    79, 'Bridgeland, Calgary', 'Calgary', 'automatic', 'hybrid', 7,
    915, 125, 132, 64, true,
    'Family-focused minivan with roomy seating for airport and mountain runs.',
    true, '["Rear Entertainment", "Power Sliding Doors", "Tri-Zone Climate", "Parking Sensors"]', '2026-01-28T11:00:00Z'),

  ('car_7', 'mock_owner_5', 'Noah Patel', 'Subaru', 'Outback', 2022,
    'https://images.unsplash.com/photo-1632995100596-6e4d13bc0a7a?q=80&w=1074&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1632995100596-6e4d13bc0a7a?q=80&w=1074&auto=format&fit=crop"]',
    74, 'Banff Trail, Calgary', 'Calgary', 'automatic', 'petrol', 5,
    522, 105, 114, 57, true,
    'All-weather wagon built for city use and mountain getaway routes.',
    true, '["AWD", "Roof Rails", "Apple CarPlay", "Adaptive Cruise Control"]', '2026-02-03T09:20:00Z'),

  ('car_8', 'mock_owner_6', 'Priya Singh', 'Ford', 'F-150', 2021,
    'https://images.unsplash.com/photo-1673734582668-48c01579432b?q=80&w=1170&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1673734582668-48c01579432b?q=80&w=1170&auto=format&fit=crop"]',
    88, 'Airdrie North', 'Airdrie', 'automatic', 'petrol', 5,
    760, 132, 140, 62, true,
    'Durable pickup for work gear, road trips, and longer Alberta drives.',
    true, '["4x4", "Tow Package", "Bluetooth", "Backup Camera"]', '2026-02-06T10:00:00Z'),

  ('car_9', 'mock_owner_7', 'Ethan Clark', 'Hyundai', 'Elantra', 2023,
    'https://images.unsplash.com/photo-1707325653284-49057765e44c?q=80&w=1074&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1707325653284-49057765e44c?q=80&w=1074&auto=format&fit=crop"]',
    46, 'ICE District, Edmonton', 'Edmonton', 'automatic', 'petrol', 5,
    402, 88, 102, 48, false,
    'Efficient sedan with low daily cost and easy urban handling.',
    true, '["Lane Assist", "Bluetooth", "USB-C Charging", "Heated Seats"]', '2026-02-04T13:00:00Z'),

  ('car_10', 'mock_owner_8', 'Olivia Roberts', 'Kia', 'Telluride', 2024,
    'https://images.unsplash.com/photo-1651041940745-9f04e2f72a1a?q=80&w=2071&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1651041940745-9f04e2f72a1a?q=80&w=2071&auto=format&fit=crop"]',
    97, 'Canmore Town Centre', 'Canmore', 'automatic', 'petrol', 7,
    595, 110, 122, 60, true,
    'Large SUV for group travel, ski weekends, and luggage-heavy trips.',
    true, '["AWD", "3rd Row Seating", "Apple CarPlay", "Panoramic Roof"]', '2026-02-01T11:10:00Z'),

  ('car_11', 'mock_owner_9', 'Lucas Green', 'Nissan', 'Rogue', 2022,
    'https://images.unsplash.com/photo-1630861825105-cefce2a4720a?q=80&w=1171&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1630861825105-cefce2a4720a?q=80&w=1171&auto=format&fit=crop"]',
    63, 'Red Deer North', 'Red Deer', 'automatic', 'petrol', 5,
    520, 100, 116, 56, true,
    'Practical crossover with comfortable seating and smooth long-drive manners.',
    true, '["AWD", "Blind Spot Monitor", "Remote Start", "Backup Camera"]', '2026-01-30T15:45:00Z'),

  ('car_12', 'mock_owner_10', 'Maya Thompson', 'Jeep', 'Wrangler', 2021,
    'https://images.unsplash.com/photo-1506015391300-4802dc74de2e?q=80&w=1259&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1506015391300-4802dc74de2e?q=80&w=1259&auto=format&fit=crop"]',
    90, 'Banff Avenue', 'Banff', 'automatic', 'petrol', 5,
    560, 102, 118, 58, true,
    'Adventure-ready SUV for scenic routes and weekend outdoor plans.',
    true, '["4x4", "Removable Top", "Navigation", "All-Terrain Tires"]', '2026-02-07T08:40:00Z'),

  ('car_13', 'mock_owner_11', 'Daniel Lee', 'Mazda', 'Mazda3', 2024,
    'https://images.unsplash.com/photo-1599491143816-8c1ea12a4e06?q=80&w=1259&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1599491143816-8c1ea12a4e06?q=80&w=1259&auto=format&fit=crop"]',
    52, 'University District, Calgary', 'Calgary', 'automatic', 'petrol', 5,
    410, 87, 101, 47, false,
    'Modern compact with premium interior and responsive city performance.',
    true, '["Apple CarPlay", "Radar Cruise", "Blind Spot Monitor", "Heated Seats"]', '2026-02-11T10:10:00Z'),

  ('car_14', 'mock_owner_12', 'Ava Nguyen', 'Audi', 'Q5', 2023,
    'https://images.unsplash.com/photo-1605494540548-deb0474f970a?q=80&w=733&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1605494540548-deb0474f970a?q=80&w=733&auto=format&fit=crop"]',
    110, 'Aspen Woods, Calgary', 'Calgary', 'automatic', 'petrol', 5,
    520, 100, 115, 56, true,
    'Luxury SUV with refined ride quality and premium comfort for longer trips.',
    true, '["Quattro AWD", "Leather Seats", "Premium Audio", "Panoramic Sunroof"]', '2026-02-08T12:35:00Z'),

  ('car_15', 'mock_owner_13', 'Henry Wilson', 'Toyota', 'RAV4', 2023,
    'https://images.unsplash.com/photo-1706509234538-9831b1b33d66?q=80&w=1171&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1706509234538-9831b1b33d66?q=80&w=1171&auto=format&fit=crop"]',
    72, 'Okotoks Olde Towne', 'Okotoks', 'automatic', 'hybrid', 5,
    580, 106, 118, 58, true,
    'Hybrid SUV that balances fuel savings with comfort on Alberta roads.',
    true, '["Hybrid Drive", "Adaptive Cruise", "Apple CarPlay", "Lane Keep Assist"]', '2026-02-09T17:20:00Z'),

  ('car_16', 'mock_owner_14', 'Zoe Carter', 'Chevrolet', 'Tahoe', 2022,
    'https://images.unsplash.com/photo-1758218921385-375f487730bd?q=80&w=1170&auto=format&fit=crop',
    '["https://images.unsplash.com/photo-1758218921385-375f487730bd?q=80&w=1170&auto=format&fit=crop"]',
    115, 'Lethbridge Westside', 'Lethbridge', 'automatic', 'petrol', 8,
    722, 118, 128, 62, true,
    'Large SUV with space for family, gear, and longer cross-province routes.',
    true, '["8 Seats", "AWD", "Large Cargo Space", "Parking Assist"]', '2026-02-02T14:55:00Z')
ON CONFLICT (id) DO NOTHING;

UPDATE cars
SET featured_by_admin = true
WHERE id IN ('car_4', 'car_10');

UPDATE cars
SET
  admin_status = 'review',
  admin_status_reason = 'Waiting on refreshed interior photos before the listing can go live again.'
WHERE id = 'car_6';

UPDATE cars
SET
  admin_status = 'hidden',
  admin_status_reason = 'Temporarily hidden while vehicle coverage details are reviewed.'
WHERE id = 'car_16';

-- ============================================================
-- Bookings (various states for demo)
-- ============================================================
INSERT INTO bookings (id, car_id, rentee_id, owner_id, rentee_name_snapshot, rentee_email_snapshot, start_date, end_date, total_price, status, message, created_at) VALUES
  ('booking_1', 'car_1', 'user_2', 'user_1', 'Alex Chen', 'alex@example.com',
    '2026-03-14', '2026-03-17', 147.00, 'approved',
    'Need a car for a weekend trip to Banff!', '2026-03-10T09:00:00Z'),

  ('booking_2', 'car_4', 'user_2', 'mock_owner_2', 'Alex Chen', 'alex@example.com',
    '2026-04-20', '2026-04-25', 460.00, 'pending',
    'Would love to try the Tesla for a road trip.', '2026-03-15T14:30:00Z'),

  ('booking_3', 'car_7', 'user_2', 'mock_owner_5', 'Alex Chen', 'alex@example.com',
    '2026-02-01', '2026-02-05', 296.00, 'completed',
    'Needed a car for moving.', '2026-01-28T11:00:00Z'),

  ('booking_4', 'car_5', 'user_2', 'mock_owner_3', 'Alex Chen', 'alex@example.com',
    '2026-03-01', '2026-03-03', 256.00, 'rejected',
    'Hoping to take the M3 for a spin.', '2026-02-25T16:00:00Z'),

  ('booking_5', 'car_2', 'user_2', 'user_1', 'Alex Chen', 'alex@example.com',
    '2026-04-15', '2026-04-19', 272.00, 'pending',
    'Planning a family trip.', '2026-03-20T10:00:00Z'),

  ('booking_6', 'car_10', 'user_2', 'mock_owner_8', 'Alex Chen', 'alex@example.com',
    '2026-01-15', '2026-01-20', 485.00, 'completed',
    'Ski trip with friends.', '2026-01-10T08:00:00Z')
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- Reviews (for completed bookings)
-- ============================================================
-- booking_3: user_2 (Alex) rented car_7 from mock_owner_5 (Noah) — completed
-- Alex reviews Noah (the car owner)
INSERT INTO reviews (id, booking_id, reviewer_id, reviewed_user_id, car_id, rating, comment, created_at) VALUES
  ('review_1', 'booking_3', 'user_2', 'mock_owner_5', 'car_7',
    5, 'Great experience renting the Outback! Noah was super responsive and the car was spotless. Perfect for our moving day.',
    '2026-02-06T10:00:00Z'),
  -- Noah reviews Alex (the rentee)
  ('review_2', 'booking_3', 'mock_owner_5', 'user_2', 'car_7',
    4, 'Alex returned the car on time and in good condition. Would rent to again.',
    '2026-02-06T14:00:00Z'),
  -- booking_6: user_2 (Alex) rented car_10 from mock_owner_8 (Olivia) — completed
  -- Alex reviews Olivia
  ('review_3', 'booking_6', 'user_2', 'mock_owner_8', 'car_10',
    5, 'The Telluride was perfect for our ski trip! Olivia even left extra blankets in the back. Highly recommend.',
    '2026-01-21T09:00:00Z'),
  -- Olivia reviews Alex
  ('review_4', 'booking_6', 'mock_owner_8', 'user_2', 'car_10',
    5, 'Alex was a fantastic renter. Car came back clean and fully fueled. Five stars!',
    '2026-01-21T12:00:00Z')
ON CONFLICT (id) DO NOTHING;

-- Update user_profiles rating aggregates to match review data
-- user_2 (Alex): reviewed by mock_owner_5 (4) and mock_owner_8 (5) → avg 4.50, count 2
-- mock_owner_5 (Noah): reviewed by user_2 (5) → avg 5.00, count 1
-- mock_owner_8 (Olivia): reviewed by user_2 (5) → avg 5.00, count 1
UPDATE user_profiles SET rating_avg = 4.50, rating_count = 2 WHERE user_id = 'user_2';
UPDATE user_profiles SET rating_avg = 5.00, rating_count = 1 WHERE user_id = 'mock_owner_5';
UPDATE user_profiles SET rating_avg = 5.00, rating_count = 1 WHERE user_id = 'mock_owner_8';
-- ============================================================
-- Conversations
-- ============================================================
INSERT INTO conversations (id, car_id, renter_id, rentee_id, created_at, updated_at) VALUES
  ('conv_1', 'car_1', 'user_1', 'user_2', '2026-03-10T09:00:00Z', '2026-03-12T14:20:00Z'),
  ('conv_2', 'car_4', 'mock_owner_2', 'user_2', '2026-03-15T14:30:00Z', '2026-03-16T10:00:00Z'),
  ('conv_3', 'car_2', 'user_1', 'user_2', '2026-03-20T10:00:00Z', '2026-03-21T09:30:00Z')
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- Messages
-- ============================================================
INSERT INTO messages (id, conversation_id, sender_id, receiver_id, sender_role, sender_name_snapshot, receiver_name_snapshot, booking_id, car_id, content, read, created_at) VALUES
  -- Conversation 1: Alex renting Sarah's Camry
  ('msg_1', 'conv_1', 'user_2', 'user_1', 'rentee', 'Alex Chen', 'Sarah Johnson', 'booking_1', 'car_1',
    'Hi Sarah! I saw your Toyota Camry listing. Would it be available Mar 14-17?', true, '2026-03-10T09:00:00Z'),
  ('msg_2', 'conv_1', 'user_1', 'user_2', 'renter', 'Sarah Johnson', 'Alex Chen', 'booking_1', 'car_1',
    'Hey Alex! Yes, the Camry is available for those dates. I have approved your booking request.', true, '2026-03-10T11:30:00Z'),
  ('msg_3', 'conv_1', 'user_2', 'user_1', 'rentee', 'Alex Chen', 'Sarah Johnson', 'booking_1', 'car_1',
    'Awesome, thank you! Where should I pick it up?', true, '2026-03-10T12:00:00Z'),
  ('msg_4', 'conv_1', 'user_1', 'user_2', 'renter', 'Sarah Johnson', 'Alex Chen', 'booking_1', 'car_1',
    'I can meet you at the Beltline Co-op parking lot. I will send the exact address closer to the date.', true, '2026-03-10T14:15:00Z'),
  ('msg_5', 'conv_1', 'user_2', 'user_1', 'rentee', 'Alex Chen', 'Sarah Johnson', 'booking_1', 'car_1',
    'Perfect, sounds great. Looking forward to the trip!', true, '2026-03-12T14:20:00Z'),

  -- Conversation 2: Alex asking about Tesla
  ('msg_6', 'conv_2', 'user_2', 'mock_owner_2', 'rentee', 'Alex Chen', 'Emily Davis', 'booking_2', 'car_4',
    'Hi Emily! I am interested in renting your Tesla Model 3 for a road trip Mar 20-25.', true, '2026-03-15T14:30:00Z'),
  ('msg_7', 'conv_2', 'mock_owner_2', 'user_2', 'renter', 'Emily Davis', 'Alex Chen', 'booking_2', 'car_4',
    'Hi Alex! The car is available. Just so you know, there are superchargers along the route to Edmonton and Jasper. Let me review your request.', false, '2026-03-16T10:00:00Z'),

  -- Conversation 3: Alex and Sarah about CR-V
  ('msg_8', 'conv_3', 'user_2', 'user_1', 'rentee', 'Alex Chen', 'Sarah Johnson', 'booking_5', 'car_2',
    'Hey Sarah! I had a great experience with the Camry. Would the CR-V be available in early April?', true, '2026-03-20T10:00:00Z'),
  ('msg_9', 'conv_3', 'user_1', 'user_2', 'renter', 'Sarah Johnson', 'Alex Chen', 'booking_5', 'car_2',
    'Hi Alex! Glad to hear it went well! Yes, the CR-V is free Apr 1-5. I will take a look at your request.', false, '2026-03-21T09:30:00Z')
ON CONFLICT (id) DO NOTHING;

COMMIT;
