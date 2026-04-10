import { eq, and, sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { cars, users, userProfiles, userPreferences } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';
import { hashPassword, verifyPassword } from './auth.service.js';

type UnifiedProfile = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  createdAt: string;
  location: string;
  verification: {
    emailVerified: boolean;
    phoneVerified: boolean;
    idVerified: boolean;
    studentVerified: boolean; // [STUDENT FEATURE] UofC student verification status
    studentEmail: string | null;
  };
};

type UnifiedPreferences = {
  activeMode: string;
  notificationsEnabled: boolean;
  rentee: {
    defaultDriverMode: string;
    preferredTravelZone: string;
    typicalDailyDistanceBand: string;
  };
  owner: {
    ownerEnabled: boolean;
    defaultTravelZoneAllowed: string;
    defaultDailyKmIncluded: number;
    extraKmFeeDefault: string;
    withDriverOffering: boolean;
    defaultDriverRate: string;
  };
};

function mapUnifiedProfile(
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: string;
    createdAt: Date;
  },
  profile: {
    location: string;
    emailVerified: boolean;
    phoneVerified: boolean;
    idVerified: boolean;
    studentVerified: boolean; // [STUDENT FEATURE] Included so frontend can show verified badge and apply discount UI
    studentEmail: string | null;
  },
): UnifiedProfile {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? undefined,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
    location: profile.location,
    verification: {
      emailVerified: profile.emailVerified,
      phoneVerified: profile.phoneVerified,
      idVerified: profile.idVerified,
      studentVerified: profile.studentVerified,
      studentEmail: profile.studentEmail,
    },
  };
}

function mapUnifiedPreferences(preferences: {
  activeMode: string;
  notificationsEnabled: boolean;
  renteeDefaultDriverMode: string;
  renteePreferredTravelZone: string;
  renteeTypicalDailyDistanceBand: string;
  ownerEnabled: boolean;
  ownerDefaultTravelZoneAllowed: string;
  ownerDefaultDailyKmIncluded: number;
  ownerExtraKmFeeDefault: string;
  ownerWithDriverOffering: boolean;
  ownerDefaultDriverRate: string;
}): UnifiedPreferences {
  return {
    activeMode: preferences.activeMode,
    notificationsEnabled: preferences.notificationsEnabled,
    rentee: {
      defaultDriverMode: preferences.renteeDefaultDriverMode,
      preferredTravelZone: preferences.renteePreferredTravelZone,
      typicalDailyDistanceBand: preferences.renteeTypicalDailyDistanceBand,
    },
    owner: {
      ownerEnabled: preferences.ownerEnabled,
      defaultTravelZoneAllowed: preferences.ownerDefaultTravelZoneAllowed,
      defaultDailyKmIncluded: preferences.ownerDefaultDailyKmIncluded,
      extraKmFeeDefault: preferences.ownerExtraKmFeeDefault,
      withDriverOffering: preferences.ownerWithDriverOffering,
      defaultDriverRate: preferences.ownerDefaultDriverRate,
    },
  };
}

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
 * Get the current user's profile in the frontend UnifiedProfile shape.
 * Creates the supporting profile row when it is missing.
 */
export async function getCurrentProfile(userId: string): Promise<UnifiedProfile> {
  const result = await db.select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'User account not found');
  }

  const profile = await ensureProfileRow(userId);
  return mapUnifiedProfile(result[0], profile);
}

/**
 * Get the current user's preferences.
 * Creates a default preferences row if one does not exist.
 */
export async function getPreferences(userId: string) {
  const preferences = await ensurePreferencesRow(userId);
  return mapUnifiedPreferences(preferences);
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
  rentee?: {
    defaultDriverMode?: string;
    preferredTravelZone?: string;
    typicalDailyDistanceBand?: string;
  };
  owner?: {
    ownerEnabled?: boolean;
    defaultTravelZoneAllowed?: string;
    defaultDailyKmIncluded?: number;
    extraKmFeeDefault?: string;
    withDriverOffering?: boolean;
    defaultDriverRate?: string;
  };
}) {
  const updates: Record<string, unknown> = { updatedAt: new Date() };

  if (data.activeMode !== undefined) updates.activeMode = data.activeMode;
  if (data.notificationsEnabled !== undefined) updates.notificationsEnabled = data.notificationsEnabled;
  if (data.rentee?.defaultDriverMode !== undefined) {
    updates.renteeDefaultDriverMode = data.rentee.defaultDriverMode;
  }
  if (data.rentee?.preferredTravelZone !== undefined) {
    updates.renteePreferredTravelZone = data.rentee.preferredTravelZone;
  }
  if (data.rentee?.typicalDailyDistanceBand !== undefined) {
    updates.renteeTypicalDailyDistanceBand = data.rentee.typicalDailyDistanceBand;
  }
  if (data.owner?.ownerEnabled !== undefined) updates.ownerEnabled = data.owner.ownerEnabled;
  if (data.owner?.defaultTravelZoneAllowed !== undefined) {
    updates.ownerDefaultTravelZoneAllowed = data.owner.defaultTravelZoneAllowed;
  }
  if (data.owner?.defaultDailyKmIncluded !== undefined) {
    updates.ownerDefaultDailyKmIncluded = data.owner.defaultDailyKmIncluded;
  }
  if (data.owner?.extraKmFeeDefault !== undefined) {
    updates.ownerExtraKmFeeDefault = data.owner.extraKmFeeDefault;
  }
  if (data.owner?.withDriverOffering !== undefined) {
    updates.ownerWithDriverOffering = data.owner.withDriverOffering;
  }
  if (data.owner?.defaultDriverRate !== undefined) {
    updates.ownerDefaultDriverRate = data.owner.defaultDriverRate;
  }

  // Ensure the preferences row exists before updating
  await ensurePreferencesRow(userId);

  await db.update(userPreferences)
    .set(updates)
    .where(eq(userPreferences.userId, userId));

  return getPreferences(userId);
}

/**
 * Change the authenticated user's password.
 * Verifies the current password before updating to the new hash.
 *
 * Throws INVALID_CREDENTIALS if currentPassword does not match.
 * Throws NOT_FOUND if the user no longer exists.
 */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const result = await db.select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'User account not found');
  }

  const valid = await verifyPassword(currentPassword, result[0].passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
  }

  const newHash = await hashPassword(newPassword);
  await db.update(users)
    .set({ passwordHash: newHash })
    .where(eq(users.id, userId));
}

/**
 * Get a public user profile by ID.
 * Returns only the information that other users should see.
 */
export async function getPublicProfile(userId: string) {
  const result = await db.select({
    id: users.id,
    name: users.name,
    createdAt: users.createdAt,
    location: userProfiles.location,
    idVerified: userProfiles.idVerified,
  })
    .from(users)
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(eq(users.id, userId))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  return {
    id: result[0].id,
    name: result[0].name,
    location: result[0].location ?? 'Calgary, AB',
    createdAt: result[0].createdAt.toISOString(),
    verification: {
      idVerified: result[0].idVerified ?? false,
    },
  };
}
