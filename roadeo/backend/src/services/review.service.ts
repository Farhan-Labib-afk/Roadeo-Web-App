import { eq, and, sql, desc } from 'drizzle-orm';
import { db } from '../config/database.js';
import { reviews, bookings, users, userProfiles, cars } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Submit a review for a completed booking.
 * Each participant can review the other exactly once per booking.
 */
export async function createReview(params: {
  bookingId: string;
  reviewerId: string;
  rating: number;
  comment: string;
}) {
  const { bookingId, reviewerId, rating, comment } = params;

  // Fetch the booking to validate
  const [booking] = await db
    .select()
    .from(bookings)
    .where(eq(bookings.id, bookingId))
    .limit(1);

  if (!booking) {
    throw new AppError(404, 'NOT_FOUND', 'Booking not found');
  }

  if (booking.status !== 'completed') {
    throw new AppError(400, 'BOOKING_NOT_COMPLETED', 'Reviews can only be submitted for completed bookings');
  }

  // Determine who is being reviewed
  const isRentee = booking.renteeId === reviewerId;
  const isOwner = booking.ownerId === reviewerId;

  if (!isRentee && !isOwner) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant in this booking');
  }

  const reviewedUserId = isRentee ? booking.ownerId : booking.renteeId;

  // Check for existing review
  const [existing] = await db
    .select({ id: reviews.id })
    .from(reviews)
    .where(and(eq(reviews.bookingId, bookingId), eq(reviews.reviewerId, reviewerId)))
    .limit(1);

  if (existing) {
    throw new AppError(409, 'ALREADY_REVIEWED', 'You have already reviewed this booking');
  }

  const reviewId = `review_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  await db.insert(reviews).values({
    id: reviewId,
    bookingId,
    reviewerId,
    reviewedUserId,
    carId: booking.carId,
    rating,
    comment: comment.trim(),
  });

  // Recalculate the reviewed user's aggregate rating
  await recalculateUserRating(reviewedUserId);

  // Fetch and return the created review with reviewer info
  return getReviewById(reviewId);
}

/**
 * Recalculate a user's rating_avg and rating_count from all reviews.
 */
async function recalculateUserRating(userId: string) {
  const [agg] = await db
    .select({
      avg: sql<string>`COALESCE(AVG(${reviews.rating})::numeric(3,2), 0)`,
      count: sql<number>`COUNT(*)::int`,
    })
    .from(reviews)
    .where(eq(reviews.reviewedUserId, userId));

  await db
    .update(userProfiles)
    .set({
      ratingAvg: agg.avg,
      ratingCount: agg.count,
      updatedAt: new Date(),
    })
    .where(eq(userProfiles.userId, userId));
}

/**
 * Get a single review by ID with reviewer details.
 */
async function getReviewById(reviewId: string) {
  const [row] = await db
    .select({
      review: reviews,
      reviewerName: users.name,
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.reviewerId, users.id))
    .where(eq(reviews.id, reviewId))
    .limit(1);

  if (!row) {
    throw new AppError(404, 'NOT_FOUND', 'Review not found');
  }

  return formatReview(row);
}

/**
 * Get all reviews for a specific car.
 */
export async function getCarReviews(carId: string) {
  const rows = await db
    .select({
      review: reviews,
      reviewerName: users.name,
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.reviewerId, users.id))
    .where(eq(reviews.carId, carId))
    .orderBy(desc(reviews.createdAt));

  // Also compute the car's aggregate rating
  const [agg] = await db
    .select({
      avg: sql<string>`COALESCE(AVG(${reviews.rating})::numeric(3,2), 0)`,
      count: sql<number>`COUNT(*)::int`,
    })
    .from(reviews)
    .where(eq(reviews.carId, carId));

  return {
    reviews: rows.map(formatReview),
    ratingAvg: Number(agg.avg),
    ratingCount: agg.count,
  };
}

/**
 * Get all reviews for a specific user (reviews about them).
 */
export async function getUserReviews(userId: string) {
  const rows = await db
    .select({
      review: reviews,
      reviewerName: users.name,
      carMake: cars.make,
      carModel: cars.model,
      carYear: cars.year,
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.reviewerId, users.id))
    .innerJoin(cars, eq(reviews.carId, cars.id))
    .where(eq(reviews.reviewedUserId, userId))
    .orderBy(desc(reviews.createdAt));

  const [agg] = await db
    .select({
      avg: sql<string>`COALESCE(AVG(${reviews.rating})::numeric(3,2), 0)`,
      count: sql<number>`COUNT(*)::int`,
    })
    .from(reviews)
    .where(eq(reviews.reviewedUserId, userId));

  return {
    reviews: rows.map((row) => ({
      ...formatReview(row),
      carTitle: `${row.carMake} ${row.carModel} ${row.carYear}`,
    })),
    ratingAvg: Number(agg.avg),
    ratingCount: agg.count,
  };
}

/**
 * Check if a user has already reviewed a specific booking.
 */
export async function getBookingReviewStatus(bookingId: string, userId: string) {
  const [existing] = await db
    .select({
      id: reviews.id,
      rating: reviews.rating,
    })
    .from(reviews)
    .where(and(eq(reviews.bookingId, bookingId), eq(reviews.reviewerId, userId)))
    .limit(1);

  return existing ? { reviewed: true, reviewId: existing.id, rating: existing.rating } : { reviewed: false };
}

function formatReview(row: {
  review: typeof reviews.$inferSelect;
  reviewerName: string;
}) {
  return {
    id: row.review.id,
    bookingId: row.review.bookingId,
    reviewerId: row.review.reviewerId,
    reviewerName: row.reviewerName,
    reviewedUserId: row.review.reviewedUserId,
    carId: row.review.carId,
    rating: row.review.rating,
    comment: row.review.comment,
    createdAt: row.review.createdAt.toISOString(),
  };
}
