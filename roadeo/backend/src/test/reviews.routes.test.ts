import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';

vi.mock('../services/review.service.js', () => ({
  createReview: vi.fn(),
  getCarReviews: vi.fn(),
  getUserReviews: vi.fn(),
  getBookingReviewStatus: vi.fn(),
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
}));

vi.mock('../middleware/validate.js', () => ({
  validate: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateParams: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

import reviewsRouter from '../routes/reviews.js';
import {
  createReview,
  getBookingReviewStatus,
  getCarReviews,
  getUserReviews,
} from '../services/review.service.js';
import { authenticate } from '../middleware/auth.js';

const mockCreateReview = vi.mocked(createReview);
const mockGetBookingReviewStatus = vi.mocked(getBookingReviewStatus);
const mockGetCarReviews = vi.mocked(getCarReviews);
const mockGetUserReviews = vi.mocked(getUserReviews);
const mockAuthenticate = vi.mocked(authenticate);

const app = express();
app.use(express.json());
app.use('/api', reviewsRouter);
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err && typeof err === 'object' && 'statusCode' in err) {
    const { statusCode, code, message } = err as { statusCode: number; code: string; message: string };
    res.status(statusCode).json({ error: { code, message } });
    return;
  }

  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
});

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

describe('Reviews API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthUser('user_rentee_1');
  });

  describe('POST /api/bookings/:id/review', () => {
    it('creates a review using the authenticated user as reviewerId', async () => {
      mockCreateReview.mockResolvedValue({
        id: 'review_1',
        bookingId: 'booking_1',
        rating: 5,
        comment: 'Great trip',
      } as never);

      const res = await request(app)
        .post('/api/bookings/booking_1/review')
        .send({
          rating: 5,
          comment: 'Great trip',
        });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        id: 'review_1',
        bookingId: 'booking_1',
        rating: 5,
      });
      expect(mockCreateReview).toHaveBeenCalledWith({
        bookingId: 'booking_1',
        reviewerId: 'user_rentee_1',
        rating: 5,
        comment: 'Great trip',
      });
    });

    it('blocks unauthenticated review submissions', async () => {
      blockAuth();

      const res = await request(app)
        .post('/api/bookings/booking_1/review')
        .send({ rating: 4, comment: 'Nice' });

      expect(res.status).toBe(401);
      expect(mockCreateReview).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/bookings/:id/review/status', () => {
    it('returns the booking review status for the authenticated user', async () => {
      mockGetBookingReviewStatus.mockResolvedValue({
        reviewed: true,
        reviewId: 'review_1',
        rating: 5,
      } as never);

      const res = await request(app).get('/api/bookings/booking_1/review/status');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        reviewed: true,
        reviewId: 'review_1',
        rating: 5,
      });
      expect(mockGetBookingReviewStatus).toHaveBeenCalledWith('booking_1', 'user_rentee_1');
    });
  });

  describe('GET /api/cars/:id/reviews', () => {
    it('returns all reviews for a car', async () => {
      mockGetCarReviews.mockResolvedValue({
        reviews: [
          {
            id: 'review_1',
            reviewerName: 'Alex Driver',
            rating: 4,
          },
        ],
        ratingAvg: 4,
        ratingCount: 1,
      } as never);

      const res = await request(app).get('/api/cars/car_1/reviews');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        reviews: [
          {
            id: 'review_1',
            reviewerName: 'Alex Driver',
            rating: 4,
          },
        ],
        ratingAvg: 4,
        ratingCount: 1,
      });
      expect(mockGetCarReviews).toHaveBeenCalledWith('car_1');
    });
  });

  describe('GET /api/users/:id/reviews', () => {
    it('returns all reviews for a user', async () => {
      mockGetUserReviews.mockResolvedValue({
        reviews: [
          {
            id: 'review_2',
            reviewerName: 'Jordan Owner',
            rating: 5,
            carTitle: 'Toyota Corolla 2024',
          },
        ],
        ratingAvg: 5,
        ratingCount: 1,
      } as never);

      const res = await request(app).get('/api/users/user_2/reviews');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        reviews: [
          {
            id: 'review_2',
            reviewerName: 'Jordan Owner',
            rating: 5,
            carTitle: 'Toyota Corolla 2024',
          },
        ],
        ratingAvg: 5,
        ratingCount: 1,
      });
      expect(mockGetUserReviews).toHaveBeenCalledWith('user_2');
    });

    it('propagates service errors through the route error handler', async () => {
      mockGetUserReviews.mockRejectedValue({
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'User not found',
      });

      const res = await request(app).get('/api/users/missing_user/reviews');

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'User not found',
        },
      });
    });
  });
});
