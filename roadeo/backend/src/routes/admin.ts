import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate, validateParams, validateQuery } from '../middleware/validate.js';
import {
  getAdminBookings,
  getAdminListings,
  getAdminOverview,
  getAdminUsers,
  updateAdminListingModeration,
  updateAdminUserAccount,
  updateAdminUserVerification,
} from '../services/admin.service.js';

const router = Router();

const userIdParamSchema = z.object({
  id: z.string().min(1, 'User ID is required'),
});

const listingIdParamSchema = z.object({
  id: z.string().min(1, 'Listing ID is required'),
});

const adminUsersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  role: z.enum(['all', 'renter', 'rentee', 'admin']).optional(),
  accountStatus: z.enum(['all', 'active', 'suspended']).optional(),
  verification: z.enum(['all', 'trusted', 'needs_review']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}).passthrough();

const adminListingsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'approved', 'review', 'hidden']).optional(),
  featured: z.union([z.literal('all'), z.literal('true'), z.literal('false')])
    .transform((value) => {
      if (value === 'all') return 'all';
      return value === 'true';
    })
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}).passthrough();

const adminBookingsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'pending', 'approved', 'rejected', 'completed', 'cancelled']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}).passthrough();

const updateAccountSchema = z.object({
  accountStatus: z.enum(['active', 'suspended']),
  reason: z.string().trim().max(300).optional(),
});

const updateVerificationSchema = z.object({
  emailVerified: z.boolean().optional(),
  phoneVerified: z.boolean().optional(),
  idVerified: z.boolean().optional(),
  studentVerified: z.boolean().optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one verification field must be provided',
});

const updateModerationSchema = z.object({
  adminStatus: z.enum(['approved', 'review', 'hidden']).optional(),
  reason: z.string().trim().max(300).optional(),
  featuredByAdmin: z.boolean().optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one moderation field must be provided',
});

router.use(authenticate, requireRole('admin'));

router.get('/admin/overview', async (_req, res, next) => {
  try {
    const overview = await getAdminOverview();
    res.status(200).json(overview);
  } catch (err) {
    next(err);
  }
});

router.get('/admin/users', validateQuery(adminUsersQuerySchema), async (req, res, next) => {
  try {
    const usersResult = await getAdminUsers(req.query as Parameters<typeof getAdminUsers>[0]);
    res.status(200).json(usersResult);
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/users/:id/account', validateParams(userIdParamSchema), validate(updateAccountSchema), async (req, res, next) => {
  try {
    const result = await updateAdminUserAccount(req.user!.userId, req.params.id, req.body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/users/:id/verification', validateParams(userIdParamSchema), validate(updateVerificationSchema), async (req, res, next) => {
  try {
    const result = await updateAdminUserVerification(req.params.id, req.body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/admin/listings', validateQuery(adminListingsQuerySchema), async (req, res, next) => {
  try {
    const listingsResult = await getAdminListings(req.query as Parameters<typeof getAdminListings>[0]);
    res.status(200).json(listingsResult);
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/listings/:id/moderation', validateParams(listingIdParamSchema), validate(updateModerationSchema), async (req, res, next) => {
  try {
    const result = await updateAdminListingModeration(req.params.id, req.body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/admin/bookings', validateQuery(adminBookingsQuerySchema), async (req, res, next) => {
  try {
    const bookingsResult = await getAdminBookings(req.query as Parameters<typeof getAdminBookings>[0]);
    res.status(200).json(bookingsResult);
  } catch (err) {
    next(err);
  }
});

export default router;
