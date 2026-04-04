import { eq, and, sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { bookings, cars, users, userProfiles } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';
import { inferCargoSpecsFromCar, sanitizeCargoSpecs } from './cargoFit.service.js';
import { enrichInventoryItem } from './inventory.service.js';
import { mapCarRecordToApiCar } from './car.mapper.js';

/**
 * Get all cars owned by a specific user (for the owner's listing management page).
 * Excludes soft-deleted cars.
 */
export async function getOwnerCars(ownerId: string, filters: {
  status?: 'all' | 'available' | 'unavailable';
  search?: string;
  page?: number;
  limit?: number;
} = {}) {
  const conditions = [
    eq(cars.ownerId, ownerId),
    sql`${cars.deletedAt} IS NULL`,
  ];

  if (filters.status === 'available') {
    conditions.push(eq(cars.available, true));
  } else if (filters.status === 'unavailable') {
    conditions.push(eq(cars.available, false));
  }

  const trimmedSearch = filters.search?.trim();
  if (trimmedSearch) {
    const pattern = `%${trimmedSearch.toLowerCase()}%`;
    conditions.push(sql`
      LOWER(${cars.make}) LIKE ${pattern}
      OR LOWER(${cars.model}) LIKE ${pattern}
      OR LOWER(${cars.location}) LIKE ${pattern}
      OR LOWER(${cars.city}) LIKE ${pattern}
      OR CAST(${cars.year} AS TEXT) LIKE ${pattern}
    `);
  }

  const limit = Math.min(filters.limit ?? 20, 50);
  const page = Math.max(filters.page ?? 1, 1);
  const offset = (page - 1) * limit;
  const whereClause = and(...conditions);

  const [rows, countResult] = await Promise.all([
    db.select()
    .from(cars)
      .where(whereClause)
      .orderBy(sql`${cars.createdAt} DESC`)
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` })
      .from(cars)
      .where(whereClause),
  ]);

  const total = countResult[0]?.count ?? 0;

  return {
    cars: rows.map((car) => mapCarRecordToApiCar(car)),
    pagination: {
      page,
      limit,
      total,
      totalPages: total > 0 ? Math.ceil(total / limit) : 0,
      hasMore: offset + limit < total,
    },
  };
}

/**
 * Get a single car by ID, scoped to the authenticated owner.
 * Returns 404 if the car does not belong to the requesting owner or
 * has been soft-deleted. Used by the owner CRUD detail route.
 */
export async function getOwnerCarById(carId: string, ownerId: string) {
  const result = await db.select()
    .from(cars)
    .where(and(
      eq(cars.id, carId),
      eq(cars.ownerId, ownerId),
      sql`${cars.deletedAt} IS NULL`,
    ))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }

  return mapCarRecordToApiCar(result[0]);
}

/**
 * Get a single car by ID with owner information.
 * Used internally (e.g. by inventory detail).
 */
export async function getCarById(carId: string) {
  const result = await db.select({
    car: cars,
    ownerName: users.name,
    ownerLocation: userProfiles.location,
    ownerRatingAvg: userProfiles.ratingAvg,
    ownerRatingCount: userProfiles.ratingCount,
    ownerCreatedAt: users.createdAt,
  })
    .from(cars)
    .innerJoin(users, eq(cars.ownerId, users.id))
    .leftJoin(userProfiles, eq(cars.ownerId, userProfiles.userId))
    .where(and(eq(cars.id, carId), sql`${cars.deletedAt} IS NULL`))
    .limit(1);

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }

  const { car, ownerName, ownerLocation, ownerRatingAvg, ownerRatingCount, ownerCreatedAt } = result[0];

  return {
    ...mapCarRecordToApiCar(car),
    owner: {
      id: car.ownerId,
      name: ownerName,
      location: ownerLocation,
      ratingAvg: ownerRatingAvg,
      ratingCount: ownerRatingCount,
      memberSince: ownerCreatedAt,
    },
  };
}

/**
 * Get a single public inventory car by ID with the detail fields
 * needed by the booking detail page. Unavailable cars are treated
 * as not found for public inventory consumers.
 */
export async function getInventoryCarById(carId: string) {
  const result = await db.select({
    car: cars,
    ownerName: users.name,
    ownerLocation: userProfiles.location,
    ownerRatingAvg: userProfiles.ratingAvg,
    ownerRatingCount: userProfiles.ratingCount,
    ownerCreatedAt: users.createdAt,
  })
    .from(cars)
    .innerJoin(users, eq(cars.ownerId, users.id))
    .leftJoin(userProfiles, eq(cars.ownerId, userProfiles.userId))
    .where(eq(cars.id, carId))
    .limit(1);

  if (result.length === 0 || !result[0].car.available || result[0].car.deletedAt !== null) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }

  const { car, ownerName, ownerLocation, ownerRatingAvg, ownerRatingCount, ownerCreatedAt } = result[0];

  const bookedDateRanges = await db.select({
    startDate: bookings.startDate,
    endDate: bookings.endDate,
  })
    .from(bookings)
    .where(and(
      eq(bookings.carId, carId),
      eq(bookings.status, 'approved'),
    ))
    .orderBy(sql`${bookings.startDate} ASC`);

  const { traits, cargoPresets } = enrichInventoryItem(car, {
    ratingAvg: ownerRatingAvg,
    ratingCount: ownerRatingCount,
  });

  return {
    ...car,
    owner: {
      id: car.ownerId,
      name: ownerName,
      location: ownerLocation,
      ratingAvg: ownerRatingAvg,
      ratingCount: ownerRatingCount,
      memberSince: ownerCreatedAt,
    },
    traits,
    cargoPresets,
    bookedDateRanges,
  };
}

/**
 * Create a new car listing. Only renters (car owners) can create listings.
 */
export async function createCar(ownerId: string, data: {
  make: string;
  model: string;
  year: number;
  imageUrl: string;
  imageUrls?: string[];
  pricePerDay: string;
  location: string;
  city: string;
  transmission: string;
  fuelType: string;
  seats: number;
  driverOption?: string;
  cargoVolumeL?: number;
  trunkDepthCm?: number;
  trunkWidthCm?: number;
  trunkHeightCm?: number;
  seatsFoldFlat?: boolean;
  description: string;
  features?: string[];
}) {
  const ownerResult = await db.select({ name: users.name })
    .from(users)
    .where(eq(users.id, ownerId))
    .limit(1);

  if (ownerResult.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Owner account not found');
  }

  const carId = `car_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const sanitizedCargo = sanitizeCargoSpecs(
    {
      cargoVolumeL: data.cargoVolumeL,
      trunkDepthCm: data.trunkDepthCm,
      trunkWidthCm: data.trunkWidthCm,
      trunkHeightCm: data.trunkHeightCm,
      seatsFoldFlat: data.seatsFoldFlat,
    },
    inferCargoSpecsFromCar({
      make: data.make,
      model: data.model,
      seats: data.seats,
    }),
  );

  const result = await db.insert(cars).values({
    id: carId,
    ownerId,
    ownerNameSnapshot: ownerResult[0].name,
    make: data.make,
    model: data.model,
    year: data.year,
    imageUrl: data.imageUrl,
    imageUrls: data.imageUrls || [],
    pricePerDay: data.pricePerDay,
    location: data.location,
    city: data.city,
    transmission: data.transmission,
    fuelType: data.fuelType,
    seats: data.seats,
    driverOption: data.driverOption || null,
    cargoVolumeL: sanitizedCargo.cargoVolumeL,
    trunkDepthCm: sanitizedCargo.trunkDepthCm,
    trunkWidthCm: sanitizedCargo.trunkWidthCm,
    trunkHeightCm: sanitizedCargo.trunkHeightCm,
    seatsFoldFlat: sanitizedCargo.seatsFoldFlat,
    description: data.description,
    features: data.features || [],
  }).returning();

  return mapCarRecordToApiCar(result[0]);
}

/**
 * Update an existing car listing. Only the owner can update their own listings.
 */
export async function updateCar(carId: string, ownerId: string, data: {
  make?: string;
  model?: string;
  year?: number;
  imageUrl?: string;
  imageUrls?: string[];
  pricePerDay?: string;
  location?: string;
  city?: string;
  transmission?: string;
  fuelType?: string;
  seats?: number;
  driverOption?: string;
  cargoVolumeL?: number;
  trunkDepthCm?: number;
  trunkWidthCm?: number;
  trunkHeightCm?: number;
  seatsFoldFlat?: boolean;
  description?: string;
  available?: boolean;
  features?: string[];
}) {
  // Verify ownership and that the listing is not soft-deleted
  const existing = await db.select()
    .from(cars)
    .where(eq(cars.id, carId))
    .limit(1);

  if (existing.length === 0 || existing[0].deletedAt !== null) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }

  if (existing[0].ownerId !== ownerId) {
    throw new AppError(403, 'NOT_OWNER', 'You can only update your own listings');
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };

  if (data.make !== undefined) updates.make = data.make;
  if (data.model !== undefined) updates.model = data.model;
  if (data.year !== undefined) updates.year = data.year;
  if (data.imageUrl !== undefined) updates.imageUrl = data.imageUrl;
  if (data.imageUrls !== undefined) updates.imageUrls = data.imageUrls;
  if (data.pricePerDay !== undefined) updates.pricePerDay = data.pricePerDay;
  if (data.location !== undefined) updates.location = data.location;
  if (data.city !== undefined) updates.city = data.city;
  if (data.transmission !== undefined) updates.transmission = data.transmission;
  if (data.fuelType !== undefined) updates.fuelType = data.fuelType;
  if (data.seats !== undefined) updates.seats = data.seats;
  if (data.driverOption !== undefined) updates.driverOption = data.driverOption;
  if (data.cargoVolumeL !== undefined) updates.cargoVolumeL = data.cargoVolumeL;
  if (data.trunkDepthCm !== undefined) updates.trunkDepthCm = data.trunkDepthCm;
  if (data.trunkWidthCm !== undefined) updates.trunkWidthCm = data.trunkWidthCm;
  if (data.trunkHeightCm !== undefined) updates.trunkHeightCm = data.trunkHeightCm;
  if (data.seatsFoldFlat !== undefined) updates.seatsFoldFlat = data.seatsFoldFlat;
  if (data.description !== undefined) updates.description = data.description;
  if (data.available !== undefined) updates.available = data.available;
  if (data.features !== undefined) updates.features = data.features;

  const cargoInputsTouched =
    data.make !== undefined ||
    data.model !== undefined ||
    data.seats !== undefined ||
    data.cargoVolumeL !== undefined ||
    data.trunkDepthCm !== undefined ||
    data.trunkWidthCm !== undefined ||
    data.trunkHeightCm !== undefined ||
    data.seatsFoldFlat !== undefined;

  if (cargoInputsTouched) {
    const inferredCargo = inferCargoSpecsFromCar({
      make: data.make ?? existing[0].make,
      model: data.model ?? existing[0].model,
      seats: data.seats ?? existing[0].seats,
    });
    const sanitizedCargo = sanitizeCargoSpecs(
      {
        cargoVolumeL: data.cargoVolumeL ?? existing[0].cargoVolumeL,
        trunkDepthCm: data.trunkDepthCm ?? existing[0].trunkDepthCm,
        trunkWidthCm: data.trunkWidthCm ?? existing[0].trunkWidthCm,
        trunkHeightCm: data.trunkHeightCm ?? existing[0].trunkHeightCm,
        seatsFoldFlat: data.seatsFoldFlat ?? existing[0].seatsFoldFlat,
      },
      inferredCargo,
    );

    updates.cargoVolumeL = sanitizedCargo.cargoVolumeL;
    updates.trunkDepthCm = sanitizedCargo.trunkDepthCm;
    updates.trunkWidthCm = sanitizedCargo.trunkWidthCm;
    updates.trunkHeightCm = sanitizedCargo.trunkHeightCm;
    updates.seatsFoldFlat = sanitizedCargo.seatsFoldFlat;
  }

  const result = await db.update(cars)
    .set(updates)
    .where(eq(cars.id, carId))
    .returning();

  return mapCarRecordToApiCar(result[0]);
}

/**
 * Soft-delete a car listing. Sets deleted_at instead of removing the row,
 * preserving booking and message history. Blocks deletion when active
 * (pending or approved) bookings exist.
 */
export async function deleteCar(carId: string, ownerId: string) {
  const existing = await db.select({ ownerId: cars.ownerId, deletedAt: cars.deletedAt })
    .from(cars)
    .where(eq(cars.id, carId))
    .limit(1);

  if (existing.length === 0 || existing[0].deletedAt !== null) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }

  if (existing[0].ownerId !== ownerId) {
    throw new AppError(403, 'NOT_OWNER', 'You can only delete your own listings');
  }

  // Block deletion if there are active bookings
  const activeBookings = await db.select({ id: bookings.id })
    .from(bookings)
    .where(and(
      eq(bookings.carId, carId),
      sql`${bookings.status} IN ('pending', 'approved')`
    ))
    .limit(1);

  if (activeBookings.length > 0) {
    throw new AppError(409, 'CONFLICT', 'Cannot delete a listing with active bookings. Cancel or complete all pending and approved bookings first.');
  }

  await db.update(cars)
    .set({ deletedAt: new Date(), available: false, updatedAt: new Date() })
    .where(eq(cars.id, carId));

  return { deleted: true };
}

/**
 * Search cars with filters. Used by the inventory/search endpoints.
 *
 * Supports filtering by: city, price range, transmission, fuel type,
 * seats, availability, driver option, and cargo volume.
 * Results are sorted by the specified field or by creation date (newest first).
 */
export async function searchCars(filters: {
  city?: string;
  minPrice?: number;
  maxPrice?: number;
  transmission?: string;
  fuelType?: string;
  minSeats?: number;
  driverMode?: string;
  minCargoVolumeL?: number;
  available?: boolean;
  sort?: string;
  limit?: number;
  offset?: number;
}) {
  const conditions = [];

  // Never show soft-deleted cars in search results
  conditions.push(sql`${cars.deletedAt} IS NULL`);

  // Only show available cars by default (unless explicitly requesting all)
  if (filters.available !== false) {
    conditions.push(eq(cars.available, true));
  }

  if (filters.city) {
    conditions.push(sql`LOWER(${cars.city}) = LOWER(${filters.city})`);
  }

  if (filters.minPrice !== undefined) {
    conditions.push(sql`${cars.pricePerDay} >= ${filters.minPrice}`);
  }

  if (filters.maxPrice !== undefined) {
    conditions.push(sql`${cars.pricePerDay} <= ${filters.maxPrice}`);
  }

  if (filters.transmission) {
    conditions.push(eq(cars.transmission, filters.transmission));
  }

  if (filters.fuelType) {
    conditions.push(eq(cars.fuelType, filters.fuelType));
  }

  if (filters.minSeats !== undefined) {
    conditions.push(sql`${cars.seats} >= ${filters.minSeats}`);
  }

  if (filters.driverMode) {
    conditions.push(sql`${cars.driverOption} = ${filters.driverMode} OR ${cars.driverOption} = 'both'`);
  }

  if (filters.minCargoVolumeL !== undefined) {
    conditions.push(sql`${cars.cargoVolumeL} >= ${filters.minCargoVolumeL}`);
  }

  // Build the sort clause
  let orderClause;
  switch (filters.sort) {
    case 'price_asc':
      orderClause = sql`${cars.pricePerDay} ASC`;
      break;
    case 'price_desc':
      orderClause = sql`${cars.pricePerDay} DESC`;
      break;
    case 'newest':
      orderClause = sql`${cars.createdAt} DESC`;
      break;
    case 'seats_desc':
      orderClause = sql`${cars.seats} DESC`;
      break;
    default:
      orderClause = sql`${cars.createdAt} DESC`;
  }

  const limit = Math.min(filters.limit || 20, 50);
  const offset = filters.offset || 0;

  // Query with owner info joined
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const results = await db.select({
    car: cars,
    ownerName: users.name,
    ownerRatingAvg: userProfiles.ratingAvg,
    ownerRatingCount: userProfiles.ratingCount,
  })
    .from(cars)
    .innerJoin(users, eq(cars.ownerId, users.id))
    .leftJoin(userProfiles, eq(cars.ownerId, userProfiles.userId))
    .where(whereClause)
    .orderBy(orderClause)
    .limit(limit)
    .offset(offset);

  // Get total count for pagination
  const countResult = await db.select({ count: sql<number>`count(*)::int` })
    .from(cars)
    .where(whereClause);

  const total = countResult[0]?.count || 0;

  return {
    cars: results.map(({ car, ownerName, ownerRatingAvg, ownerRatingCount }) => {
      const { traits, cargoPresets } = enrichInventoryItem(car, {
        ratingAvg: ownerRatingAvg,
        ratingCount: ownerRatingCount,
      });

      return {
        ...car,
        ownerName,
        ownerRatingAvg,
        ownerRatingCount,
        traits,
        cargoPresets,
      };
    }),
    pagination: {
      total,
      limit,
      offset,
      hasMore: offset + limit < total,
    },
  };
}
