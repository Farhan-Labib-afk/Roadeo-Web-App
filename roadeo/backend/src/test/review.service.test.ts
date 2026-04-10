import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('../config/database.js', () => ({
  db: mockDb,
}));

import {
  createReview,
  getBookingReviewStatus,
  getCarReviews,
  getUserReviews,
} from '../services/review.service.js';
import { AppError } from '../middleware/errorHandler.js';

type QueryChain = {
  from: ReturnType<typeof vi.fn>;
  innerJoin: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  orderBy: ReturnType<typeof vi.fn>;
  values: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>;
};

let selectResults: unknown[][] = [];
let insertResults: unknown[][] = [];
let updateResults: unknown[][] = [];

function makeChain(rows: unknown[]): QueryChain {
  const chain = {} as QueryChain;
  chain.from = vi.fn(() => chain);
  chain.innerJoin = vi.fn(() => chain);
  chain.where = vi.fn(() => chain);
  chain.limit = vi.fn(() => chain);
  chain.orderBy = vi.fn(() => chain);
  chain.values = vi.fn(() => chain);
  chain.set = vi.fn(() => chain);
  chain.then = (resolve, reject) => Promise.resolve(rows).then(resolve, reject);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  selectResults = [];
  insertResults = [];
  updateResults = [];
  mockDb.select.mockImplementation(() => makeChain(selectResults.shift() ?? []));
  mockDb.insert.mockImplementation(() => makeChain(insertResults.shift() ?? []));
  mockDb.update.mockImplementation(() => makeChain(updateResults.shift() ?? []));
});

describe('review.service createReview', () => {
  it('creates a review, trims the comment, and returns the formatted payload', async () => {
    const createdAt = new Date('2026-04-09T18:30:00.000Z');
    selectResults = [
      [{
        id: 'booking_1',
        carId: 'car_1',
        ownerId: 'owner_1',
        renteeId: 'rentee_1',
        status: 'completed',
      }],
      [],
      [{ avg: '4.50', count: 2 }],
      [{
        review: {
          id: 'review_123',
          bookingId: 'booking_1',
          reviewerId: 'rentee_1',
          reviewedUserId: 'owner_1',
          carId: 'car_1',
          rating: 5,
          comment: 'Great experience',
          createdAt,
        },
        reviewerName: 'Rentee Name',
      }],
    ];

    const result = await createReview({
      bookingId: 'booking_1',
      reviewerId: 'rentee_1',
      rating: 5,
      comment: '  Great experience  ',
    });

    expect(mockDb.insert).toHaveBeenCalledOnce();
    const insertChain = mockDb.insert.mock.results[0]?.value as QueryChain;
    expect(insertChain.values).toHaveBeenCalledOnce();
    expect(insertChain.values.mock.calls[0][0]).toMatchObject({
      bookingId: 'booking_1',
      reviewerId: 'rentee_1',
      reviewedUserId: 'owner_1',
      carId: 'car_1',
      rating: 5,
      comment: 'Great experience',
    });

    expect(mockDb.update).toHaveBeenCalledOnce();
    const updateChain = mockDb.update.mock.results[0]?.value as QueryChain;
    expect(updateChain.set).toHaveBeenCalledOnce();
    expect(updateChain.set.mock.calls[0][0]).toMatchObject({
      ratingAvg: '4.50',
      ratingCount: 2,
    });
    expect(updateChain.set.mock.calls[0][0].updatedAt).toBeInstanceOf(Date);

    expect(result).toEqual({
      id: 'review_123',
      bookingId: 'booking_1',
      reviewerId: 'rentee_1',
      reviewerName: 'Rentee Name',
      reviewedUserId: 'owner_1',
      carId: 'car_1',
      rating: 5,
      comment: 'Great experience',
      createdAt: createdAt.toISOString(),
    });
  });

  it('rejects reviews for bookings that are not completed', async () => {
    selectResults = [[{
      id: 'booking_1',
      carId: 'car_1',
      ownerId: 'owner_1',
      renteeId: 'rentee_1',
      status: 'approved',
    }]];

    await expect(
      createReview({
        bookingId: 'booking_1',
        reviewerId: 'rentee_1',
        rating: 4,
        comment: 'Nice trip',
      }),
    ).rejects.toMatchObject<AppError>({
      statusCode: 400,
      code: 'BOOKING_NOT_COMPLETED',
      message: 'Reviews can only be submitted for completed bookings',
    });
  });

  it('rejects reviewers who are not participants in the booking', async () => {
    selectResults = [[{
      id: 'booking_1',
      carId: 'car_1',
      ownerId: 'owner_1',
      renteeId: 'rentee_1',
      status: 'completed',
    }]];

    await expect(
      createReview({
        bookingId: 'booking_1',
        reviewerId: 'outsider_1',
        rating: 2,
        comment: 'Should fail',
      }),
    ).rejects.toMatchObject<AppError>({
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'You are not a participant in this booking',
    });
  });

  it('rejects duplicate reviews by the same reviewer for the same booking', async () => {
    selectResults = [
      [{
        id: 'booking_1',
        carId: 'car_1',
        ownerId: 'owner_1',
        renteeId: 'rentee_1',
        status: 'completed',
      }],
      [{ id: 'review_existing' }],
    ];

    await expect(
      createReview({
        bookingId: 'booking_1',
        reviewerId: 'rentee_1',
        rating: 5,
        comment: 'Duplicate',
      }),
    ).rejects.toMatchObject<AppError>({
      statusCode: 409,
      code: 'ALREADY_REVIEWED',
      message: 'You have already reviewed this booking',
    });
  });
});

describe('review.service getCarReviews', () => {
  it('returns formatted reviews with aggregate rating data', async () => {
    const createdAt = new Date('2026-04-01T10:00:00.000Z');
    selectResults = [
      [{
        review: {
          id: 'review_1',
          bookingId: 'booking_1',
          reviewerId: 'user_1',
          reviewedUserId: 'user_2',
          carId: 'car_1',
          rating: 4,
          comment: 'Smooth pickup',
          createdAt,
        },
        reviewerName: 'Alex Driver',
      }],
      [{ avg: '4.00', count: 1 }],
    ];

    const result = await getCarReviews('car_1');

    expect(result).toEqual({
      reviews: [{
        id: 'review_1',
        bookingId: 'booking_1',
        reviewerId: 'user_1',
        reviewerName: 'Alex Driver',
        reviewedUserId: 'user_2',
        carId: 'car_1',
        rating: 4,
        comment: 'Smooth pickup',
        createdAt: createdAt.toISOString(),
      }],
      ratingAvg: 4,
      ratingCount: 1,
    });
  });
});

describe('review.service getUserReviews', () => {
  it('includes car title in each formatted user review', async () => {
    const createdAt = new Date('2026-04-03T15:00:00.000Z');
    selectResults = [
      [{
        review: {
          id: 'review_2',
          bookingId: 'booking_2',
          reviewerId: 'user_3',
          reviewedUserId: 'user_2',
          carId: 'car_9',
          rating: 5,
          comment: 'Very reliable',
          createdAt,
        },
        reviewerName: 'Jordan Owner',
        carMake: 'Toyota',
        carModel: 'Corolla',
        carYear: 2024,
      }],
      [{ avg: '5.00', count: 1 }],
    ];

    const result = await getUserReviews('user_2');

    expect(result).toEqual({
      reviews: [{
        id: 'review_2',
        bookingId: 'booking_2',
        reviewerId: 'user_3',
        reviewerName: 'Jordan Owner',
        reviewedUserId: 'user_2',
        carId: 'car_9',
        rating: 5,
        comment: 'Very reliable',
        createdAt: createdAt.toISOString(),
        carTitle: 'Toyota Corolla 2024',
      }],
      ratingAvg: 5,
      ratingCount: 1,
    });
  });
});

describe('review.service getBookingReviewStatus', () => {
  it('returns reviewed false when no review exists', async () => {
    selectResults = [[]];

    const result = await getBookingReviewStatus('booking_1', 'user_1');

    expect(result).toEqual({ reviewed: false });
  });

  it('returns the stored review status when a review exists', async () => {
    selectResults = [[{ id: 'review_5', rating: 3 }]];

    const result = await getBookingReviewStatus('booking_1', 'user_1');

    expect(result).toEqual({
      reviewed: true,
      reviewId: 'review_5',
      rating: 3,
    });
  });
});
