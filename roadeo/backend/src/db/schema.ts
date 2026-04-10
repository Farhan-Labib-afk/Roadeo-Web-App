import { sql } from 'drizzle-orm';
import { pgTable, text, boolean, integer, numeric, timestamp, jsonb, unique, uniqueIndex, date } from 'drizzle-orm/pg-core';

// 1. Users
export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').unique().notNull(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  accountStatus: text('account_status').notNull().default('active'),
  accountStatusReason: text('account_status_reason').notNull().default(''),
  phone: text('phone'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 2. User profiles
export const userProfiles = pgTable('user_profiles', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  avatarUrl: text('avatar_url'),
  bio: text('bio').notNull().default(''),
  location: text('location').notNull().default('Calgary, AB'),
  emailVerified: boolean('email_verified').notNull().default(true),
  phoneVerified: boolean('phone_verified').notNull().default(false),
  idVerified: boolean('id_verified').notNull().default(false),
  ratingAvg: numeric('rating_avg', { precision: 3, scale: 2 }).notNull().default('0.00'),
  ratingCount: integer('rating_count').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  studentEmail: text('student_email'), // [STUDENT FEATURE] UofC student verification fields
  studentVerified: boolean('student_verified').notNull().default(false),
  studentVerifiedAt: timestamp('student_verified_at', { withTimezone: true }),
});

// 3. User preferences
export const userPreferences = pgTable('user_preferences', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  activeMode: text('active_mode').notNull().default('rentee'),
  notificationsEnabled: boolean('notifications_enabled').notNull().default(true),

  renteeDefaultDriverMode: text('rentee_default_driver_mode').notNull().default('without'),
  renteePreferredTravelZone: text('rentee_preferred_travel_zone').notNull().default('province'),
  renteeTypicalDailyDistanceBand: text('rentee_typical_daily_distance_band').notNull().default('100_250'),

  ownerEnabled: boolean('owner_enabled').notNull().default(false),
  ownerDefaultTravelZoneAllowed: text('owner_default_travel_zone_allowed').notNull().default('province'),
  ownerDefaultDailyKmIncluded: integer('owner_default_daily_km_included').notNull().default(200),
  ownerExtraKmFeeDefault: text('owner_extra_km_fee_default').notNull().default(''),
  ownerWithDriverOffering: boolean('owner_with_driver_offering').notNull().default(false),
  ownerDefaultDriverRate: text('owner_default_driver_rate').notNull().default(''),

  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 4. Cars
export const cars = pgTable('cars', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull().references(() => users.id),
  ownerNameSnapshot: text('owner_name_snapshot').notNull(),
  make: text('make').notNull(),
  model: text('model').notNull(),
  year: integer('year').notNull(),
  imageUrl: text('image_url').notNull(),
  imageUrls: jsonb('image_urls').notNull().default([]),
  pricePerDay: numeric('price_per_day', { precision: 10, scale: 2 }).notNull(),
  location: text('location').notNull(),
  city: text('city').notNull(),
  transmission: text('transmission').notNull(),
  fuelType: text('fuel_type').notNull(),
  seats: integer('seats').notNull(),
  driverOption: text('driver_option'),
  cargoVolumeL: integer('cargo_volume_l').notNull().default(0),
  trunkDepthCm: integer('trunk_depth_cm').notNull().default(0),
  trunkWidthCm: integer('trunk_width_cm').notNull().default(0),
  trunkHeightCm: integer('trunk_height_cm').notNull().default(0),
  seatsFoldFlat: boolean('seats_fold_flat').notNull().default(false),
  description: text('description').notNull(),
  available: boolean('available').notNull().default(true),
  adminStatus: text('admin_status').notNull().default('approved'),
  adminStatusReason: text('admin_status_reason').notNull().default(''),
  featuredByAdmin: boolean('featured_by_admin').notNull().default(false),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  features: jsonb('features').notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 5. Bookings
export const bookings = pgTable('bookings', {
  id: text('id').primaryKey(),
  carId: text('car_id').notNull().references(() => cars.id),
  renteeId: text('rentee_id').notNull().references(() => users.id),
  ownerId: text('owner_id').notNull().references(() => users.id),
  renteeNameSnapshot: text('rentee_name_snapshot'),
  renteeEmailSnapshot: text('rentee_email_snapshot'),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  endDate: date('end_date', { mode: 'string' }).notNull(),
  totalPrice: numeric('total_price', { precision: 10, scale: 2 }).notNull(),
  status: text('status').notNull().default('pending'),
  message: text('message'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 6. Reviews
export const reviews = pgTable('reviews', {
  id: text('id').primaryKey(),
  bookingId: text('booking_id').notNull().references(() => bookings.id),
  reviewerId: text('reviewer_id').notNull().references(() => users.id),
  reviewedUserId: text('reviewed_user_id').notNull().references(() => users.id),
  carId: text('car_id').notNull().references(() => cars.id),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 7. Conversations
export const conversations = pgTable('conversations', {
  id: text('id').primaryKey(),
  carId: text('car_id').references(() => cars.id),
  renterId: text('renter_id').notNull().references(() => users.id),
  renteeId: text('rentee_id').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  uniqueParticipants: unique('uq_convo_participants').on(table.carId, table.renterId, table.renteeId),
  uniqueNullCarParticipants: uniqueIndex('uq_convo_null_car_participants')
    .on(table.renterId, table.renteeId)
    .where(sql`${table.carId} IS NULL`),
}));

// 8. Verified Student Profile
// [STUDENT FEATURE] One-time tokens for verifying @ucalgary.ca email addresses
export const studentVerificationTokens = pgTable('student_verification_tokens', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  studentEmail: text('student_email').notNull(),
  token: text('token').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 9. Messages
export const messages = pgTable('messages', {
  id: text('id').primaryKey(),
  conversationId: text('conversation_id').notNull().references(() => conversations.id, { onDelete: 'cascade' }),
  senderId: text('sender_id').notNull().references(() => users.id),
  receiverId: text('receiver_id').notNull().references(() => users.id),
  senderRole: text('sender_role').notNull(),
  senderNameSnapshot: text('sender_name_snapshot'),
  receiverNameSnapshot: text('receiver_name_snapshot'),
  bookingId: text('booking_id').references(() => bookings.id),
  carId: text('car_id').references(() => cars.id),
  content: text('content').notNull(),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
