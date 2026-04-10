import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { db } from '../config/database.js';
import { env } from '../config/env.js';
import { users, userProfiles, userPreferences } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';
import type { AccountStatus, JwtPayload, UserRole } from '../types/index.js';

const SALT_ROUNDS = 12;
const TOKEN_EXPIRY = '24h';

function mapAuthUser(user: {
  id: string;
  email: string;
  name: string;
  role: string;
  accountStatus?: string;
  accountStatusReason?: string;
  phone: string | null;
  createdAt: Date;
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    accountStatus: user.accountStatus ?? 'active',
    accountStatusReason: user.accountStatusReason ?? '',
    phone: user.phone ?? undefined,
    createdAt: user.createdAt.toISOString(),
  };
}

function ensureAccountIsActive(user: {
  id: string;
  role: string;
  accountStatus: string;
  accountStatusReason: string;
}) {
  if (user.accountStatus === 'suspended') {
    throw new AppError(
      403,
      'ACCOUNT_SUSPENDED',
      user.accountStatusReason.trim() || 'This account has been suspended by platform support.',
    );
  }
}

/**
 * Hash a plaintext password using bcrypt with 12 salt rounds.
 */
export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, SALT_ROUNDS);
}

/**
 * Compare a plaintext password against a bcrypt hash.
 */
export async function verifyPassword(plaintext: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plaintext, hash);
}

/**
 * Sign a JWT token containing the user's id, email, and role.
 * Token expires in 24 hours.
 */
export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
}

/**
 * Verify and decode a JWT token. Throws on expiry or invalid signature
 * (caught by the global error handler as TokenExpiredError / JsonWebTokenError).
 */
export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}

/**
 * Register a new user account. Creates entries in users, user_profiles,
 * and user_preferences tables. Returns the signed JWT and basic user info.
 *
 * Throws CONFLICT if the email is already registered.
 */
export async function registerUser(data: {
  email: string;
  password: string;
  name: string;
  role: UserRole;
  phone?: string;
}) {
  const normalizedEmail = data.email.toLowerCase();

  // Check if email is already taken
  const existing = await db.select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing.length > 0) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(data.password);
  const userId = `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAt = new Date();

  // Insert user, profile, and preferences atomically so a partial
  // failure cannot leave orphaned or half-created accounts.
  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      id: userId,
      email: normalizedEmail,
      passwordHash,
      name: data.name,
      role: data.role,
      accountStatus: 'active',
      accountStatusReason: '',
      phone: data.phone || null,
      createdAt,
    });

    await tx.insert(userProfiles).values({
      userId,
      location: 'Calgary, AB',
    });

    await tx.insert(userPreferences).values({
      userId,
      activeMode: data.role === 'renter' ? 'owner' : 'rentee',
      ownerEnabled: data.role === 'renter',
    });
  });

  const token = signToken({ userId, email: normalizedEmail, role: data.role });

  return {
    token,
    user: {
      id: userId,
      email: normalizedEmail,
      name: data.name,
      role: data.role,
      phone: data.phone?.trim() || undefined,
      createdAt: createdAt.toISOString(),
    },
  };
}

/**
 * Authenticate a user by email and password.
 * Returns the signed JWT and basic user info.
 *
 * Throws INVALID_CREDENTIALS if email not found or password doesn't match.
 */
export async function loginUser(email: string, password: string) {
  const result = await db.select()
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const user = result[0];
  const passwordValid = await verifyPassword(password, user.passwordHash);

  if (!passwordValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  ensureAccountIsActive({
    id: user.id,
    role: user.role,
    accountStatus: user.accountStatus as AccountStatus,
    accountStatusReason: user.accountStatusReason,
  });

  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
  });

  return {
    token,
    user: mapAuthUser(user),
  };
}

/**
 * Get the full profile of the currently authenticated user.
 * Joins users, user_profiles, and user_preferences tables.
 *
 * Throws NOT_FOUND if the user ID doesn't exist (shouldn't happen with valid JWT).
 */
export async function getCurrentUser(userId: string) {
  const result = await db.select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'User account not found');
  }

  const user = result[0];
  ensureAccountIsActive({
    id: user.id,
    role: user.role,
    accountStatus: user.accountStatus as AccountStatus,
    accountStatusReason: user.accountStatusReason,
  });
  return mapAuthUser(user);
}

export async function getAuthUserAccess(userId: string) {
  const result = await db.select({
    id: users.id,
    email: users.email,
    role: users.role,
    accountStatus: users.accountStatus,
    accountStatusReason: users.accountStatusReason,
  })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(401, 'TOKEN_INVALID', 'Authentication required. Please log in again');
  }

  const user = result[0];
  ensureAccountIsActive({
    id: user.id,
    role: user.role,
    accountStatus: user.accountStatus as AccountStatus,
    accountStatusReason: user.accountStatusReason,
  });

  return {
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
  };
}
