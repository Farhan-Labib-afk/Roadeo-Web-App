import { Router } from 'express';
import { z } from 'zod';
import { validate, validateParams, validateQuery } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import {
  getUserBookings,
  getBookingById,
  createBooking,
  updateBookingStatus,
  getCarBookedDates,
} from '../services/booking.service.js';

const router = Router();

// Validation schemas
const bookingIdParamSchema = z.object({
  id: z.string().min(1, 'Booking ID is required'),
});

const bookingQuerySchema = z.object({
  role: z.enum(['as_owner', 'as_rentee']).optional(),
  status: z.enum(['pending', 'approved', 'rejected', 'completed', 'cancelled']).optional(),
  carId: z.string().optional(),
  car_id: z.string().optional(),
  upcomingOnly: z.enum(['true', 'false']).optional(),
}).passthrough();

const createBookingSchema = z.object({
  carId: z.string().min(1, 'Car ID is required'),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  message: z.string().max(500).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['approved', 'rejected', 'completed', 'cancelled']),
  message: z.string().max(500).optional(),
});

/**
 * GET /api/bookings
 *
 * Get bookings for the authenticated user.
 * Query params:
 *   role: 'as_owner' or 'as_rentee' (default: both)
 *   status: filter by booking status
 *   car_id: filter by car (for availability calendar)
 */
router.get('/bookings', authenticate, validateQuery(bookingQuerySchema), async (req, res, next) => {
  try {
    // If car_id is provided, return booked dates for that car
    const requestedCarId = (req.query.carId || req.query.car_id) as string | undefined;

    if (requestedCarId) {
      const dates = await getCarBookedDates(requestedCarId);
      res.status(200).json({ bookedDates: dates });
      return;
    }

    const result = await getUserBookings(req.user!.userId, {
      role: req.query.role as 'as_owner' | 'as_rentee' | undefined,
      status: req.query.status as string | undefined,
      upcomingOnly: req.query.upcomingOnly === 'true',
    });
    res.status(200).json({ bookings: result });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/bookings/:id
 *
 * Get a single booking with full details.
 * Only the owner or rentee can view the booking.
 */
router.get('/bookings/:id', authenticate, validateParams(bookingIdParamSchema), async (req, res, next) => {
  try {
    const booking = await getBookingById(req.params.id, req.user!.userId);
    res.status(200).json(booking);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/bookings
 *
 * Create a new booking request. The booking starts in 'pending' status.
 * The car owner must approve it before the trip is confirmed.
 */
router.post('/bookings', authenticate, validate(createBookingSchema), async (req, res, next) => {
  try {
    const booking = await createBooking({
      carId: req.body.carId,
      renteeId: req.user!.userId,
      startDate: req.body.startDate,
      endDate: req.body.endDate,
      message: req.body.message,
    });
    res.status(201).json(booking);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/bookings/:id/status
 *
 * Update a booking's status. Enforces the state machine:
 *   pending  → approved (owner), rejected (owner), cancelled (rentee)
 *   approved → completed (owner), cancelled (either, 24h+ before start)
 */
router.patch('/bookings/:id/status', authenticate, validateParams(bookingIdParamSchema), validate(updateStatusSchema), async (req, res, next) => {
  try {
    const booking = await updateBookingStatus(
      req.params.id,
      req.user!.userId,
      req.body.status,
      req.body.message,
    );
    res.status(200).json(booking);
  } catch (err) {
    next(err);
  }
});

export default router;
