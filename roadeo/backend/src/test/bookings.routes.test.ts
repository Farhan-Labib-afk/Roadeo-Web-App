import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';

vi.mock('../services/booking.service.js', () => ({
  getUserBookings: vi.fn(),
  getBookingById: vi.fn(),
  createBooking: vi.fn(),
  updateBookingStatus: vi.fn(),
  getCarBookedDates: vi.fn(),
}));

vi.mock('../middleware/auth.js', () => ({
  authenticate: vi.fn((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { user?: { userId: string; email: string; role: string } }).user = {
      userId: 'user_rentee_1',
      email: 'rentee@example.com',
      role: 'rentee',
    };
    next();
  }),
  requireRole: vi.fn((...roles: string[]) => (req: Request, res: Response, next: NextFunction) => {
    const user = (req as Request & { user?: { userId: string; email: string; role: string } }).user;
    if (!user || !roles.includes(user.role)) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Forbidden' } });
      return;
    }
    next();
  }),
}));

vi.mock('../middleware/validate.js', () => ({
  validate: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateParams: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateQuery: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

import bookingsRouter from '../routes/bookings.js';
import { AppError, errorHandler } from '../middleware/errorHandler.js';
import {
  createBooking,
  getBookingById,
  getCarBookedDates,
  getUserBookings,
  updateBookingStatus,
} from '../services/booking.service.js';
import { authenticate } from '../middleware/auth.js';

const mockGetUserBookings = vi.mocked(getUserBookings);
const mockGetBookingById = vi.mocked(getBookingById);
const mockCreateBooking = vi.mocked(createBooking);
const mockUpdateBookingStatus = vi.mocked(updateBookingStatus);
const mockGetCarBookedDates = vi.mocked(getCarBookedDates);
const mockAuthenticate = vi.mocked(authenticate);

const app = express();
app.use(express.json());
app.use('/api', bookingsRouter);
app.use(errorHandler);

function setAuthUser(userId: string, role: 'renter' | 'rentee' | 'admin' = 'rentee') {
  mockAuthenticate.mockImplementation((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { user?: { userId: string; email: string; role: string } }).user = {
      userId,
      email: `${userId}@example.com`,
      role,
    };
    next();
  });
}

function blockAuth() {
  mockAuthenticate.mockImplementation((_req: Request, res: Response) => {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
  });
}

describe('Bookings API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthUser('user_rentee_1');
  });

  describe('GET /api/bookings', () => {
    it('returns booked dates in compatibility mode when only car_id is provided', async () => {
      mockGetCarBookedDates.mockResolvedValue([
        '2026-04-12',
        '2026-04-13',
      ] as never);

      const res = await request(app).get('/api/bookings').query({ car_id: 'car_1' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        bookedDates: ['2026-04-12', '2026-04-13'],
      });
      expect(mockGetCarBookedDates).toHaveBeenCalledWith('car_1');
      expect(mockGetUserBookings).not.toHaveBeenCalled();
    });

    it('returns the normal bookings payload for standard listing queries', async () => {
      mockGetUserBookings.mockResolvedValue({
        bookings: [
          {
            id: 'booking_1',
            status: 'approved',
          },
        ],
        pagination: {
          total: 1,
          page: 2,
          limit: 5,
        },
      } as never);

      const res = await request(app).get('/api/bookings').query({
        role: 'as_owner',
        status: 'approved',
        carId: 'car_1',
        upcomingOnly: 'true',
        page: '2',
        limit: '5',
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        bookings: [{ id: 'booking_1', status: 'approved' }],
        pagination: { total: 1, page: 2, limit: 5 },
      });
      expect(mockGetUserBookings).toHaveBeenCalledWith('user_rentee_1', {
        role: 'as_owner',
        status: 'approved',
        carId: 'car_1',
        upcomingOnly: true,
        page: '2',
        limit: '5',
      });
    });

    it('blocks unauthenticated booking list requests', async () => {
      blockAuth();

      const res = await request(app).get('/api/bookings');

      expect(res.status).toBe(401);
      expect(mockGetUserBookings).not.toHaveBeenCalled();
    });

    it('blocks authenticated users outside renter/rentee roles', async () => {
      setAuthUser('user_admin_1', 'admin');

      const res = await request(app).get('/api/bookings');

      expect(res.status).toBe(403);
      expect(mockGetUserBookings).not.toHaveBeenCalled();
      expect(mockGetCarBookedDates).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/bookings/:id', () => {
    it('returns a single booking for the authenticated user', async () => {
      mockGetBookingById.mockResolvedValue({
        id: 'booking_1',
        ownerName: 'Owner Name',
        renteeName: 'Rentee Name',
      } as never);

      const res = await request(app).get('/api/bookings/booking_1');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: 'booking_1',
        ownerName: 'Owner Name',
      });
      expect(mockGetBookingById).toHaveBeenCalledWith('booking_1', 'user_rentee_1');
    });
  });

  describe('POST /api/bookings', () => {
    it('creates a booking using the authenticated user as renteeId', async () => {
      mockCreateBooking.mockResolvedValue({
        id: 'booking_new',
        status: 'pending',
      } as never);

      const res = await request(app)
        .post('/api/bookings')
        .send({
          carId: 'car_1',
          startDate: '2026-04-15',
          endDate: '2026-04-18',
          message: 'Looking forward to it',
        });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        id: 'booking_new',
        status: 'pending',
      });
      expect(mockCreateBooking).toHaveBeenCalledWith({
        carId: 'car_1',
        renteeId: 'user_rentee_1',
        startDate: '2026-04-15',
        endDate: '2026-04-18',
        message: 'Looking forward to it',
      });
    });

    it('blocks non-rentees from creating bookings', async () => {
      setAuthUser('user_owner_1', 'renter');

      const res = await request(app)
        .post('/api/bookings')
        .send({
          carId: 'car_1',
          startDate: '2026-04-15',
          endDate: '2026-04-18',
        });

      expect(res.status).toBe(403);
      expect(mockCreateBooking).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /api/bookings/:id/status', () => {
    it('updates booking status with the authenticated user and optional message', async () => {
      setAuthUser('user_owner_1', 'renter');
      mockUpdateBookingStatus.mockResolvedValue({
        id: 'booking_1',
        status: 'approved',
      } as never);

      const res = await request(app)
        .patch('/api/bookings/booking_1/status')
        .send({
          status: 'approved',
          message: 'Approved for your dates',
        });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: 'booking_1',
        status: 'approved',
      });
      expect(mockUpdateBookingStatus).toHaveBeenCalledWith(
        'booking_1',
        'user_owner_1',
        'approved',
        'Approved for your dates',
      );
    });

    it('propagates service errors through the route error handler', async () => {
      mockUpdateBookingStatus.mockRejectedValue(
        new AppError(409, 'CONFLICT', 'Cannot cancel after trip start'),
      );

      const res = await request(app)
        .patch('/api/bookings/booking_2/status')
        .send({
          status: 'cancelled',
        });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: {
          code: 'CONFLICT',
          message: 'Cannot cancel after trip start',
        },
      });
    });

    it('maps approved booking exclusion conflicts to DATE_CONFLICT', async () => {
      const pgError = new Error('exclusion constraint failed') as Error & {
        code: string;
        constraint: string;
      };
      pgError.code = '23P01';
      pgError.constraint = 'ex_bookings_approved_no_overlap';
      mockUpdateBookingStatus.mockRejectedValue(pgError);

      const res = await request(app)
        .patch('/api/bookings/booking_3/status')
        .send({
          status: 'approved',
        });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: {
          code: 'DATE_CONFLICT',
          message: 'This car already has an approved booking that overlaps with those dates',
        },
      });
    });
  });
});
