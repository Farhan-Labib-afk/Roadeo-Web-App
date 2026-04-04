import { Router } from 'express';
import { z } from 'zod';
import { validate, validateParams } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import {
  createReview,
  getCarReviews,
  getUserReviews,
  getBookingReviewStatus,
} from '../services/review.service.js';

const router = Router();

const bookingIdParamSchema = z.object({
  id: z.string().min(1, 'Booking ID is required'),
});

const carIdParamSchema = z.object({
  id: z.string().min(1, 'Car ID is required'),
});

const userIdParamSchema = z.object({
  id: z.string().min(1, 'User ID is required'),
});

const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional().default(''),
});

/**
 * POST /api/bookings/:id/review
 *
 * Submit a review for a completed booking. Each participant
 * can review the other party exactly once per booking.
 */
router.post('/bookings/:id/review', authenticate, validateParams(bookingIdParamSchema), validate(createReviewSchema), async (req, res, next) => {
  try {
    const review = await createReview({
      bookingId: req.params.id,
      reviewerId: req.user!.userId,
      rating: req.body.rating,
      comment: req.body.comment ?? '',
    });
    res.status(201).json(review);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/bookings/:id/review/status
 *
 * Check whether the authenticated user has already reviewed this booking.
 */
router.get('/bookings/:id/review/status', authenticate, validateParams(bookingIdParamSchema), async (req, res, next) => {
  try {
    const status = await getBookingReviewStatus(req.params.id, req.user!.userId);
    res.status(200).json(status);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/cars/:id/reviews
 *
 * Get all reviews for a specific car listing.
 */
router.get('/cars/:id/reviews', validateParams(carIdParamSchema), async (req, res, next) => {
  try {
    const result = await getCarReviews(req.params.id);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/users/:id/reviews
 *
 * Get all reviews about a specific user.
 */
router.get('/users/:id/reviews', validateParams(userIdParamSchema), async (req, res, next) => {
  try {
    const result = await getUserReviews(req.params.id);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
