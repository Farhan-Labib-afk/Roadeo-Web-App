/**
 * Shared TypeScript types for the Roadeo backend.
 * These mirror the frontend types in roadeo/frontend/src/app/types.ts
 * to maintain a consistent data contract across the stack.
 */

export type UserRole = 'renter' | 'rentee' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type AdminListingStatus = 'approved' | 'review' | 'hidden';
export type DriverOption = 'with' | 'without' | 'both';
export type BookingStatus = 'pending' | 'approved' | 'rejected' | 'completed' | 'cancelled';
export type Transmission = 'automatic' | 'manual';
export type FuelType = 'petrol' | 'diesel' | 'electric' | 'hybrid';

/**
 * JWT payload stored inside the token.
 * Kept minimal — only what's needed for auth checks.
 */
export interface JwtPayload {
  userId: string;
  email: string;
  role: UserRole;
}

/**
 * Extends Express Request to include the authenticated user.
 * Available on all routes that pass through the auth middleware.
 */
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}
