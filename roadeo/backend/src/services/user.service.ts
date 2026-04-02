import { eq, and, sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { cars, users, userProfiles, userPreferences } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Ensure a user_profiles row exists for the given userId.
 * Creates one with defaults if missing. Returns the row.
 */
export async function ensureProfileRow(userId: string) {
  const existing = await db.select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);

  if (existing.length > 0) return existing[0];

  await db.insert(userProfiles).values({
    userId,
    location: 'Calgary, AB',
  });

  const created = await db.select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);

  return created[0];
}

/**
 * Ensure a user_preferences row exists for the given userId.
 * Creates one with defaults if missing. Returns the row.
 */
export async function ensurePreferencesRow(userId: string) {
  const existing = await db.select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  if (existing.length > 0) return existing[0];

  await db.insert(userPreferences).values({
    userId,
    activeMode: 'rentee',
    ownerEnabled: false,
  });

  const created = await db.select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  return created[0];
}

/**
 * Update the current user's basic info (name, phone) and profile fields.
 * Only provided fields are updated — omitted fields keep their current values.
 */
export async function updateProfile(userId: string, data: {
  name?: string;
  email?: string;
  phone?: string;
  bio?: string;
  location?: string;
}) {
  // Update users table fields if provided
  const userUpdates: Record<string, unknown> = {};
  if (data.name !== undefined) userUpdates.name = data.name;
  if (data.email !== undefined) {
    const normalizedEmail = data.email.toLowerCase();
    const existingEmail = await db.select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existingEmail.length > 0 && existingEmail[0].id !== userId) {
      throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
    }

    userUpdates.email = normalizedEmail;
  }
  if (data.phone !== undefined) userUpdates.phone = data.phone;

  if (Object.keys(userUpdates).length > 0) {
    const result = await db.update(users)
      .set(userUpdates)
      .where(eq(users.id, userId))
      .returning({ id: users.id });

    if (result.length === 0) {
      throw new AppError(404, 'NOT_FOUND', 'User account not found');
    }
  }

  // Update profile table fields if provided
  const profileUpdates: Record<string, unknown> = {};
  if (data.bio !== undefined) profileUpdates.bio = data.bio;
  if (data.location !== undefined) profileUpdates.location = data.location;

  if (Object.keys(profileUpdates).length > 0) {
    // Ensure the profile row exists before updating
    await ensureProfileRow(userId);
    profileUpdates.updatedAt = new Date();
    await db.update(userProfiles)
      .set(profileUpdates)
      .where(eq(userProfiles.userId, userId));
  }

  return { updated: true };
}

/**
 * Get the current user's preferences.
 * Creates a default preferences row if one does not exist.
 */
export async function getPreferences(userId: string) {
  return ensurePreferencesRow(userId);
}

/**
 * Get the authenticated user's owner status summary.
 * Creates a default preferences row if one does not exist.
 */
export async function getOwnerStatus(userId: string) {
  const [prefs, listingCountResult] = await Promise.all([
    ensurePreferencesRow(userId),
    db.select({
      count: sql<number>`count(*)::int`,
    })
      .from(cars)
      .where(and(eq(cars.ownerId, userId), sql`${cars.deletedAt} IS NULL`)),
  ]);

  const listingCount = listingCountResult[0]?.count ?? 0;

  return {
    ownerEnabled: prefs.ownerEnabled || listingCount > 0,
    listingCount,
  };
}

/**
 * Update the current user's preferences.
 * Only provided fields are updated.
 */
export async function updatePreferences(userId: string, data: {
  activeMode?: string;
  notificationsEnabled?: boolean;
  renteeDefaultDriverMode?: string;
  renteePreferredTravelZone?: string;
  renteeTypicalDailyDistanceBand?: string;
  ownerEnabled?: boolean;
  ownerDefaultTravelZoneAllowed?: string;
  ownerDefaultDailyKmIncluded?: number;
  ownerExtraKmFeeDefault?: string;
  ownerWithDriverOffering?: boolean;
  ownerDefaultDriverRate?: string;
}) {
  const updates: Record<string, unknown> = { updatedAt: new Date() };

  // Map camelCase input fields to the Drizzle schema column references
  if (data.activeMode !== undefined) updates.activeMode = data.activeMode;
  if (data.notificationsEnabled !== undefined) updates.notificationsEnabled = data.notificationsEnabled;
  if (data.renteeDefaultDriverMode !== undefined) updates.renteeDefaultDriverMode = data.renteeDefaultDriverMode;
  if (data.renteePreferredTravelZone !== undefined) updates.renteePreferredTravelZone = data.renteePreferredTravelZone;
  if (data.renteeTypicalDailyDistanceBand !== undefined) updates.renteeTypicalDailyDistanceBand = data.renteeTypicalDailyDistanceBand;
  if (data.ownerEnabled !== undefined) updates.ownerEnabled = data.ownerEnabled;
  if (data.ownerDefaultTravelZoneAllowed !== undefined) updates.ownerDefaultTravelZoneAllowed = data.ownerDefaultTravelZoneAllowed;
  if (data.ownerDefaultDailyKmIncluded !== undefined) updates.ownerDefaultDailyKmIncluded = data.ownerDefaultDailyKmIncluded;
  if (data.ownerExtraKmFeeDefault !== undefined) updates.ownerExtraKmFeeDefault = data.ownerExtraKmFeeDefault;
  if (data.ownerWithDriverOffering !== undefined) updates.ownerWithDriverOffering = data.ownerWithDriverOffering;
  if (data.ownerDefaultDriverRate !== undefined) updates.ownerDefaultDriverRate = data.ownerDefaultDriverRate;

  // Ensure the preferences row exists before updating
  await ensurePreferencesRow(userId);

  await db.update(userPreferences)
    .set(updates)
    .where(eq(userPreferences.userId, userId));

  return { updated: true };
}

/**
 * Get a public user profile by ID.
 * Returns only the information that other users should see.
 */
export async function getPublicProfile(userId: string) {
  const result = await db.select({
    id: users.id,
    name: users.name,
    role: users.role,
    createdAt: users.createdAt,
    avatarUrl: userProfiles.avatarUrl,
    bio: userProfiles.bio,
    location: userProfiles.location,
    ratingAvg: userProfiles.ratingAvg,
    ratingCount: userProfiles.ratingCount,
  })
    .from(users)
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(eq(users.id, userId))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  return result[0];
}
