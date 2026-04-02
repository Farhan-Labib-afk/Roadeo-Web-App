import { eq, and, sql, or } from 'drizzle-orm';
import { db } from '../config/database.js';
import { bookings, cars, users } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';
import type { BookingStatus } from '../types/index.js';

/**
 * Valid booking status transitions, enforced server-side.
 *
 * State machine:
 *   pending  → approved  (owner approves)
 *   pending  → rejected  (owner rejects)
 *   pending  → cancelled (rentee cancels)
 *   approved → completed (owner marks trip done, or end date passes)
 *   approved → cancelled (either party, at least 24h before start)
 */
const VALID_TRANSITIONS: Record<string, { to: BookingStatus; by: 'owner' | 'rentee' | 'either' }[]> = {
  pending: [
    { to: 'approved', by: 'owner' },
    { to: 'rejected', by: 'owner' },
    { to: 'cancelled', by: 'rentee' },
  ],
  approved: [
    { to: 'completed', by: 'owner' },
    { to: 'cancelled', by: 'either' },
  ],
};

/**
 * Get bookings for a user. Filters by role (as owner or as rentee)
 * and optionally by status. Includes car details for display.
 */
export async function getUserBookings(userId: string, filters: {
  role?: 'as_owner' | 'as_rentee';
  status?: string;
  upcomingOnly?: boolean;
}) {
  const conditions = [];

  if (filters.role === 'as_owner') {
    conditions.push(eq(bookings.ownerId, userId));
  } else if (filters.role === 'as_rentee') {
    conditions.push(eq(bookings.renteeId, userId));
  } else {
    // Default: show all bookings where user is either owner or rentee
    conditions.push(or(eq(bookings.ownerId, userId), eq(bookings.renteeId, userId)));
  }

  if (filters.status) {
    conditions.push(eq(bookings.status, filters.status));
  }

  // When upcomingOnly is true, only return bookings whose end date is
  // still in the future and that are in an active state.
  if (filters.upcomingOnly) {
    conditions.push(sql`${bookings.endDate} > NOW()`);
    conditions.push(sql`${bookings.status} IN ('pending', 'approved')`);
  }

  const results = await db.select({
    booking: bookings,
    car: cars,
    ownerName: sql<string>`owner_user.name`.as('owner_name'),
    renteeName: sql<string>`rentee_user.name`.as('rentee_name'),
  })
    .from(bookings)
    .innerJoin(cars, eq(bookings.carId, cars.id))
    .innerJoin(
      sql`users AS owner_user`,
      sql`${bookings.ownerId} = owner_user.id`
    )
    .innerJoin(
      sql`users AS rentee_user`,
      sql`${bookings.renteeId} = rentee_user.id`
    )
    .where(and(...conditions))
    .orderBy(sql`${bookings.createdAt} DESC`);

  return results.map(({ booking, car, ownerName, renteeName }) => ({
    ...booking,
    car,
    ownerName,
    renteeName,
  }));
}

/**
 * Get a single booking by ID with car and participant details.
 * Payload shape matches the list endpoint for frontend consistency.
 */
export async function getBookingById(bookingId: string, userId: string) {
  const result = await db.select({
    booking: bookings,
    car: cars,
    ownerName: sql<string>`owner_user.name`.as('owner_name'),
    renteeName: sql<string>`rentee_user.name`.as('rentee_name'),
  })
    .from(bookings)
    .innerJoin(cars, eq(bookings.carId, cars.id))
    .innerJoin(
      sql`users AS owner_user`,
      sql`${bookings.ownerId} = owner_user.id`,
    )
    .innerJoin(
      sql`users AS rentee_user`,
      sql`${bookings.renteeId} = rentee_user.id`,
    )
    .where(eq(bookings.id, bookingId))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Booking not found');
  }

  const { booking, car, ownerName, renteeName } = result[0];

  // Only the owner or rentee can view the booking
  if (booking.ownerId !== userId && booking.renteeId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this booking');
  }

  return {
    ...booking,
    car,
    ownerName,
    renteeName,
  };
}

/**
 * Create a new booking request. Only rentees can create bookings.
 * Validates that the car exists, is available, and the dates don't
 * conflict with existing approved bookings.
 */
export async function createBooking(data: {
  carId: string;
  renteeId: string;
  startDate: string;
  endDate: string;
  message?: string;
}) {
  // Verify the car exists and is available
  const carResult = await db.select()
    .from(cars)
    .where(eq(cars.id, data.carId))
    .limit(1);

  if (carResult.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }

  const car = carResult[0];

  // Reject bookings on soft-deleted listings
  if (car.deletedAt !== null) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }

  if (!car.available) {
    throw new AppError(400, 'VALIDATION_ERROR', 'This car is not currently available for booking');
  }

  // Prevent booking your own car
  if (car.ownerId === data.renteeId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'You cannot book your own car');
  }

  const startDate = new Date(data.startDate);
  const endDate = new Date(data.endDate);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Start date and end date must be valid ISO date strings');
  }

  if (endDate <= startDate) {
    throw new AppError(400, 'VALIDATION_ERROR', 'End date must be after start date');
  }

  const renteeResult = await db.select({
    name: users.name,
    email: users.email,
  })
    .from(users)
    .where(eq(users.id, data.renteeId))
    .limit(1);

  if (renteeResult.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'User account not found');
  }

  const rentee = renteeResult[0];

  // Check for date conflicts with existing approved bookings on this car
  const conflicts = await db.select({ id: bookings.id })
    .from(bookings)
    .where(and(
      eq(bookings.carId, data.carId),
      eq(bookings.status, 'approved'),
      sql`${bookings.startDate} < ${endDate.toISOString()}`,
      sql`${bookings.endDate} > ${startDate.toISOString()}`
    ))
    .limit(1);

  if (conflicts.length > 0) {
    throw new AppError(409, 'DATE_CONFLICT', 'This car already has an approved booking that overlaps with your requested dates');
  }

  // Calculate total price
  const days = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const totalPrice = (days * parseFloat(car.pricePerDay)).toFixed(2);

  const bookingId = `booking_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const result = await db.insert(bookings).values({
    id: bookingId,
    carId: data.carId,
    renteeId: data.renteeId,
    ownerId: car.ownerId,
    renteeNameSnapshot: rentee.name,
    renteeEmailSnapshot: rentee.email,
    startDate,
    endDate,
    totalPrice,
    status: 'pending',
    message: data.message || null,
  }).returning();

  return result[0];
}

/**
 * Update a booking's status. Enforces the state machine transitions
 * and checks that the requesting user has permission for the transition.
 */
export async function updateBookingStatus(
  bookingId: string,
  userId: string,
  newStatus: BookingStatus,
  rejectionMessage?: string
) {
  const result = await db.select()
    .from(bookings)
    .where(eq(bookings.id, bookingId))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Booking not found');
  }

  const booking = result[0];
  const currentStatus = booking.status as BookingStatus;

  // Determine the user's role in this booking
  const isOwner = booking.ownerId === userId;
  const isRentee = booking.renteeId === userId;

  if (!isOwner && !isRentee) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this booking');
  }

  // Check if the transition is valid
  const allowedTransitions = VALID_TRANSITIONS[currentStatus];
  if (!allowedTransitions) {
    throw new AppError(400, 'INVALID_TRANSITION', `Booking with status '${currentStatus}' cannot be updated`);
  }

  const transition = allowedTransitions.find((t) => t.to === newStatus);
  if (!transition) {
    throw new AppError(400, 'INVALID_TRANSITION', `Cannot change booking status from '${currentStatus}' to '${newStatus}'`);
  }

  // Check permission for this specific transition
  if (transition.by === 'owner' && !isOwner) {
    throw new AppError(403, 'FORBIDDEN', 'Only the car owner can perform this action');
  }
  if (transition.by === 'rentee' && !isRentee) {
    throw new AppError(403, 'FORBIDDEN', 'Only the rentee can perform this action');
  }

  // For approved → cancelled: enforce 24h before start policy
  if (currentStatus === 'approved' && newStatus === 'cancelled') {
    const hoursUntilStart = (booking.startDate.getTime() - Date.now()) / (1000 * 60 * 60);
    if (hoursUntilStart < 24) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Bookings can only be cancelled at least 24 hours before the start date');
    }
  }

  // For pending → approved: check for date conflicts with other approved bookings
  if (newStatus === 'approved') {
    const conflicts = await db.select({ id: bookings.id })
      .from(bookings)
      .where(and(
        eq(bookings.carId, booking.carId),
        eq(bookings.status, 'approved'),
        sql`${bookings.id} != ${bookingId}`,
        sql`${bookings.startDate} < ${booking.endDate.toISOString()}`,
        sql`${bookings.endDate} > ${booking.startDate.toISOString()}`
      ))
      .limit(1);

    if (conflicts.length > 0) {
      throw new AppError(409, 'DATE_CONFLICT', 'Another approved booking already exists for these dates');
    }
  }

  // Build update payload
  const updateData: Record<string, unknown> = {
    status: newStatus,
    updatedAt: new Date(),
  };

  // Store rejection message if provided
  if (newStatus === 'rejected' && rejectionMessage) {
    updateData.message = rejectionMessage;
  }

  const updated = await db.update(bookings)
    .set(updateData)
    .where(eq(bookings.id, bookingId))
    .returning();

  return updated[0];
}

/**
 * Get booked dates for a specific car.
 * Returns approved booking date ranges so the frontend can show
 * unavailable dates on the booking calendar.
 */
export async function getCarBookedDates(carId: string) {
  const result = await db.select({
    startDate: bookings.startDate,
    endDate: bookings.endDate,
  })
    .from(bookings)
    .where(and(
      eq(bookings.carId, carId),
      eq(bookings.status, 'approved')
    ))
    .orderBy(sql`${bookings.startDate} ASC`);

  return result;
}
