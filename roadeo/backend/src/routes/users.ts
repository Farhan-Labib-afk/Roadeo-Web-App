import { Router } from 'express';
import { z } from 'zod';
import { validate, validateParams } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { getCurrentUser } from '../services/auth.service.js';
import { updateProfile, getPreferences, updatePreferences, getPublicProfile, getOwnerStatus } from '../services/user.service.js';

const router = Router();

// Validation schemas
const updateProfileSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(20).optional(),
  bio: z.string().max(500).optional(),
  location: z.string().min(1).max(100).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field must be provided to update',
});

const updatePreferencesSchema = z.object({
  activeMode: z.enum(['rentee', 'owner']).optional(),
  notificationsEnabled: z.boolean().optional(),
  renteeDefaultDriverMode: z.enum(['with', 'without']).optional(),
  renteePreferredTravelZone: z.enum(['city', 'province', 'cross-province']).optional(),
  renteeTypicalDailyDistanceBand: z.enum(['under_100', '100_250', '250_plus']).optional(),
  ownerEnabled: z.boolean().optional(),
  ownerDefaultTravelZoneAllowed: z.enum(['city', 'province', 'canada']).optional(),
  ownerDefaultDailyKmIncluded: z.number().int().min(50).max(1000).optional(),
  ownerExtraKmFeeDefault: z.string().max(10).optional(),
  ownerWithDriverOffering: z.boolean().optional(),
  ownerDefaultDriverRate: z.string().max(10).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one preference must be provided to update',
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
    const user = await getCurrentUser(req.user!.userId);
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
    // Return the updated full profile
    const user = await getCurrentUser(req.user!.userId);
    res.status(200).json(user);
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
    await updatePreferences(req.user!.userId, req.body);
    const prefs = await getPreferences(req.user!.userId);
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
    const prefs = await getPreferences(req.user!.userId);
    res.status(200).json({
      ownerEnabled: prefs.ownerEnabled,
      activeMode:   prefs.activeMode,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
