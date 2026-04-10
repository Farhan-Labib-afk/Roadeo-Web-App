import { Router } from 'express';
import { z } from 'zod';
import { validate, validateParams } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { getCurrentProfile, updateProfile, getPreferences, updatePreferences, getPublicProfile, getOwnerStatus, changePassword } from '../services/user.service.js';

const router = Router();
const phoneSchema = z.string().trim().regex(/^[0-9+(). -]{7,20}$/, 'Phone number format is invalid');

// Validation schemas
const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().email().optional(),
  phone: phoneSchema.optional(),
  location: z.string().trim().min(1).max(100).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field must be provided to update',
});

const preferencesSchema = z.object({
  activeMode: z.enum(['rentee', 'owner']).optional(),
  notificationsEnabled: z.boolean().optional(),
  rentee: z.object({
    defaultDriverMode: z.enum(['with', 'without']).optional(),
    preferredTravelZone: z.enum(['city', 'province', 'cross-province']).optional(),
    typicalDailyDistanceBand: z.enum(['under_100', '100_250', '250_plus']).optional(),
  }).partial().optional(),
  owner: z.object({
    ownerEnabled: z.boolean().optional(),
    defaultTravelZoneAllowed: z.enum(['city', 'province', 'canada']).optional(),
    defaultDailyKmIncluded: z.number().int().min(50).max(1000).optional(),
    extraKmFeeDefault: z.string().trim().max(10).optional(),
    withDriverOffering: z.boolean().optional(),
    defaultDriverRate: z.string().trim().max(10).optional(),
  }).partial().optional(),
});

const updatePreferencesSchema = preferencesSchema.superRefine((data, ctx) => {
  const hasRenteeUpdates = Boolean(data.rentee && Object.keys(data.rentee).length > 0);
  const hasOwnerUpdates = Boolean(data.owner && Object.keys(data.owner).length > 0);
  if (
    data.activeMode === undefined &&
    data.notificationsEnabled === undefined &&
    !hasRenteeUpdates &&
    !hasOwnerUpdates
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'At least one preference must be provided to update',
    });
  }
});

const userIdParamSchema = z.object({
  id: z.string().min(1, 'User ID is required'),
});

/**
 * GET /api/me
 *
 * Get the full profile of the authenticated user.
 * Includes user info, profile details, and preferences.
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await getCurrentProfile(req.user!.userId);
    res.status(200).json(user);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/me
 *
 * Update the authenticated user's profile fields.
 * Accepts partial updates — only provided fields are changed.
 */
router.patch('/me', authenticate, validate(updateProfileSchema), async (req, res, next) => {
  try {
    await updateProfile(req.user!.userId, req.body);
    const user = await getCurrentProfile(req.user!.userId);
    res.status(200).json(user);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/me/password
 *
 * Change the authenticated user's password.
 * Requires the current password for verification before applying the new one.
 */
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

router.patch('/me/password', authenticate, validate(changePasswordSchema), async (req, res, next) => {
  try {
    await changePassword(req.user!.userId, req.body.currentPassword, req.body.newPassword);
    res.status(200).json({ message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/me/preferences
 *
 * Get the authenticated user's preferences.
 */
router.get('/me/preferences', authenticate, async (req, res, next) => {
  try {
    const prefs = await getPreferences(req.user!.userId);
    res.status(200).json(prefs);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/me/owner-status
 *
 * Get the authenticated user's owner-mode summary.
 */
router.get('/me/owner-status', authenticate, async (req, res, next) => {
  try {
    const status = await getOwnerStatus(req.user!.userId);
    res.status(200).json(status);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/me/preferences
 *
 * Update the authenticated user's preferences.
 * Accepts partial updates.
 */
router.patch('/me/preferences', authenticate, validate(updatePreferencesSchema), async (req, res, next) => {
  try {
    const prefs = await updatePreferences(req.user!.userId, req.body);
    res.status(200).json(prefs);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/users/:id/public
 *
 * Get a public user profile. Only returns information visible to other users
 * (name, location, rating, bio). No email/phone/preferences.
 */
router.get('/users/:id/public', authenticate, validateParams(userIdParamSchema), async (req, res, next) => {
  try {
    const profile = await getPublicProfile(req.params.id);
    res.status(200).json(profile);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/owner/status
 *
 * Return whether the authenticated user has owner mode enabled.
 * Used by the frontend to gate owner-specific UI elements.
 */
router.get('/owner/status', authenticate, async (req, res, next) => {
  try {
    const status = await getOwnerStatus(req.user!.userId);
    res.status(200).json(status);
  } catch (err) {
    next(err);
  }
});

export default router;
