import { eq, and, sql, or } from 'drizzle-orm';
import { db } from '../config/database.js';
import { bookings, cars, users } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';
import type { BookingStatus } from '../types/index.js';
import { mapCarRecordToApiCar } from './car.mapper.js';
import { userProfiles } from '../db/schema.js';

type MutableBookingStatus = Exclude<BookingStatus, 'pending'>;

/**
 * Valid booking status transitions, enforced server-side.
 */
const VALID_TRANSITIONS: Record<string, { to: MutableBookingStatus; by: 'owner' | 'rentee' | 'either' }[]> = {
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

export async function getUserBookings(userId: string, filters: {
  role?: 'as_owner' | 'as_rentee';
  status?: string;
  carId?: string;
  upcomingOnly?: boolean;
  page?: number;
  limit?: number;
}) {
  const conditions = [];

  if (filters.role === 'as_owner') {
    conditions.push(eq(bookings.ownerId, userId));
  } else if (filters.role === 'as_rentee') {
    conditions.push(eq(bookings.renteeId, userId));
  } else {
    conditions.push(or(eq(bookings.ownerId, userId), eq(bookings.renteeId, userId)));
  }

  if (filters.status) {
    conditions.push(eq(bookings.status, filters.status));
  }

  if (filters.carId) {
    conditions.push(eq(bookings.carId, filters.carId));
  }

  if (filters.upcomingOnly) {
    conditions.push(sql`${bookings.endDate} > NOW()`);
    conditions.push(eq(bookings.status, 'approved'));
  }

  const whereClause = and(...conditions);
  const page = Math.max(filters.page ?? 1, 1);
  const limit = Math.min(filters.limit ?? 20, 50);
  const offset = (page - 1) * limit;

  const [results, countResult] = await Promise.all([
    db.select({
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
      .where(whereClause)
      .orderBy(sql`${bookings.createdAt} DESC`)
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` })
      .from(bookings)
      .where(whereClause),
  ]);

  return {
    bookings: results.map(({ booking, car, ownerName, renteeName }) => ({
      ...booking,
      car: mapCarRecordToApiCar(car, ownerName),
      ownerName,
      renteeName,
    })),
    pagination: {
      page,
      limit,
      total: countResult[0]?.count ?? 0,
      hasMore: offset + limit < (countResult[0]?.count ?? 0),
    },
  };
}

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
  if (booking.ownerId !== userId && booking.renteeId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this booking');
  }

  return {
    ...booking,
    car: mapCarRecordToApiCar(car, ownerName),
    ownerName,
    renteeName,
  };
}

export async function createBooking(data: {
  carId: string;
  renteeId: string;
  startDate: string;
  endDate: string;
  message?: string;
}) {
  const carResult = await db.select()
    .from(cars)
    .where(eq(cars.id, data.carId))
    .limit(1);

  if (carResult.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }

  const car = carResult[0];
  if (car.deletedAt !== null) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }
  if (!car.available) {
    throw new AppError(400, 'VALIDATION_ERROR', 'This car is not currently available for booking');
  }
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
  if (startDate <= new Date()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Start date must be in the future');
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

  const days = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const basePrice = days * parseFloat(car.pricePerDay);
  // [STUDENT FEATURE] Apply 20% discount for verified UofC students
  const profileResult = await db.select({ studentVerified: userProfiles.studentVerified })
    .from(userProfiles)
    .where(eq(userProfiles.userId, data.renteeId))
    .limit(1);

  const STUDENT_DISCOUNT = 0.20;
  const isStudent = profileResult[0]?.studentVerified ?? false;
  const totalPrice = (isStudent ? basePrice * (1 - STUDENT_DISCOUNT) : basePrice).toFixed(2);

  const bookingId = `booking_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const rentee = renteeResult[0];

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

export async function updateBookingStatus(
  bookingId: string,
  userId: string,
  newStatus: MutableBookingStatus,
  rejectionMessage?: string,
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
  const isOwner = booking.ownerId === userId;
  const isRentee = booking.renteeId === userId;

  if (!isOwner && !isRentee) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this booking');
  }

  const allowedTransitions = VALID_TRANSITIONS[currentStatus];
  if (!allowedTransitions) {
    throw new AppError(400, 'INVALID_TRANSITION', `Booking with status '${currentStatus}' cannot be updated`);
  }

  const transition = allowedTransitions.find((candidate) => candidate.to === newStatus);
  if (!transition) {
    throw new AppError(400, 'INVALID_TRANSITION', `Cannot change booking status from '${currentStatus}' to '${newStatus}'`);
  }

  if (transition.by === 'owner' && !isOwner) {
    throw new AppError(403, 'FORBIDDEN', 'Only the car owner can perform this action');
  }
  if (transition.by === 'rentee' && !isRentee) {
    throw new AppError(403, 'FORBIDDEN', 'Only the rentee can perform this action');
  }

  if (currentStatus === 'approved' && newStatus === 'cancelled') {
    const hoursUntilStart = (booking.startDate.getTime() - Date.now()) / (1000 * 60 * 60);
    if (hoursUntilStart < 24) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Bookings can only be cancelled at least 24 hours before the start date');
    }
  }

  if (newStatus === 'rejected' && (!rejectionMessage || !rejectionMessage.trim())) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Rejecting a booking requires a message');
  }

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

  const updateData: Record<string, unknown> = {
    status: newStatus,
    updatedAt: new Date(),
  };

  if (newStatus === 'rejected' && rejectionMessage) {
    updateData.message = rejectionMessage.trim();
  }

  const updated = await db.update(bookings)
    .set(updateData)
    .where(eq(bookings.id, bookingId))
    .returning();

  return updated[0];
}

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
