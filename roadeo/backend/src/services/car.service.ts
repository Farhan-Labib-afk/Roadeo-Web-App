import { eq, and, sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { bookings, cars, users, userProfiles } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';
import { inferCargoSpecsFromCar, sanitizeCargoSpecs } from './cargoFit.service.js';
import { enrichInventoryItem } from './inventory.service.js';
import { mapCarRecordToApiCar } from './car.mapper.js';

const MIN_CAR_IMAGES = 3;
const MAX_CAR_IMAGES = 6;
const ARCHIVE_RETENTION_DAYS = 90;
const ARCHIVE_RETENTION_MS = ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const BOOKING_TIME_ZONE = 'America/Edmonton';

function todayDateOnly(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BOOKING_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

function normalizeDateOnly(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value;
}

function normalizeImageUrls(imageUrls: string[] | undefined): string[] {
  if (!Array.isArray(imageUrls)) {
    return [];
  }

  return Array.from(
    new Set(
      imageUrls
        .map((url) => url.trim())
        .filter((url) => url.length > 0),
    ),
  );
}

function resolveRequiredImages(data: {
  imageUrl?: string;
  imageUrls?: string[];
}): { imageUrl: string; imageUrls: string[] } {
  const normalizedImageUrls = normalizeImageUrls(data.imageUrls);
  const normalizedCover = data.imageUrl?.trim();

  if (!normalizedCover) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cover image is required');
  }

  if (normalizedImageUrls.length < MIN_CAR_IMAGES) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Please provide at least ${MIN_CAR_IMAGES} unique car photos`,
    );
  }

  if (normalizedImageUrls.length > MAX_CAR_IMAGES) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Please provide no more than ${MAX_CAR_IMAGES} unique car photos`,
    );
  }

  if (normalizedImageUrls[0] !== normalizedCover) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'imageUrl must match the first entry in imageUrls',
    );
  }

  return {
    imageUrl: normalizedImageUrls[0],
    imageUrls: normalizedImageUrls,
  };
}

function resolveOptionalImages(data: {
  imageUrl?: string;
  imageUrls?: string[];
}): { imageUrl?: string; imageUrls?: string[] } {
  const hasImageUrl = data.imageUrl !== undefined;
  const hasImageUrls = data.imageUrls !== undefined;

  if (!hasImageUrl && !hasImageUrls) {
    return {};
  }

  if (!hasImageUrl || !hasImageUrls) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'imageUrl and imageUrls must be updated together',
    );
  }

  const normalizedImageUrls = normalizeImageUrls(data.imageUrls);
  const normalizedCover = data.imageUrl?.trim();

  if (!normalizedCover) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cover image is required');
  }

  if (normalizedImageUrls.length < MIN_CAR_IMAGES) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Please provide at least ${MIN_CAR_IMAGES} unique car photos`,
    );
  }

  if (normalizedImageUrls.length > MAX_CAR_IMAGES) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Please provide no more than ${MAX_CAR_IMAGES} unique car photos`,
    );
  }

  if (normalizedImageUrls[0] !== normalizedCover) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'imageUrl must match the first entry in imageUrls',
    );
  }

  return {
    imageUrl: normalizedImageUrls[0],
    imageUrls: normalizedImageUrls,
  };
}

function archiveCutoffDate(now = new Date()): Date {
  return new Date(now.getTime() - ARCHIVE_RETENTION_MS);
}

function archiveExpiresAt(deletedAt: Date): Date {
  return new Date(deletedAt.getTime() + ARCHIVE_RETENTION_MS);
}

function archiveDaysRemaining(deletedAt: Date, now = new Date()): number {
  const expiresAt = archiveExpiresAt(deletedAt).getTime();
  const remainingMs = expiresAt - now.getTime();
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
}

async function purgeExpiredArchivedCars(ownerId?: string) {
  const cutoff = archiveCutoffDate();

  const conditions = [
    sql`${cars.deletedAt} IS NOT NULL`,
    sql`${cars.deletedAt} < ${cutoff}`,
  ];

  if (ownerId) {
    conditions.push(eq(cars.ownerId, ownerId));
  }

  await db.delete(cars).where(and(...conditions));
}

function mapArchivedCarRecordToApiCar(car: typeof cars.$inferSelect) {
  const deletedAt = car.deletedAt;
  const base = mapCarRecordToApiCar(car);

  if (!deletedAt) {
    return {
      ...base,
      archived: false,
    };
  }

  return {
    ...base,
    archived: true,
    deletedAt: deletedAt.toISOString(),
    archiveExpiresAt: archiveExpiresAt(deletedAt).toISOString(),
    archiveDaysRemaining: archiveDaysRemaining(deletedAt),
  };
}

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
  await purgeExpiredArchivedCars(ownerId);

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
 * Get archived cars owned by a specific user.
 * Only returns soft-deleted cars that are still within the 90-day archive window.
 */
export async function getArchivedOwnerCars(ownerId: string, filters: {
  search?: string;
  page?: number;
  limit?: number;
} = {}) {
  await purgeExpiredArchivedCars(ownerId);

  const conditions = [
    eq(cars.ownerId, ownerId),
    sql`${cars.deletedAt} IS NOT NULL`,
    sql`${cars.deletedAt} >= ${archiveCutoffDate()}`,
  ];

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
      .orderBy(sql`${cars.deletedAt} DESC`)
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` })
      .from(cars)
      .where(whereClause),
  ]);

  const total = countResult[0]?.count ?? 0;

  return {
    cars: rows.map((car) => mapArchivedCarRecordToApiCar(car)),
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
  await purgeExpiredArchivedCars(ownerId);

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
 * Get a single public car by ID with owner information.
 * Used internally (e.g. by inventory detail).
 */
export async function getCarById(carId: string) {
  await purgeExpiredArchivedCars();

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
    .where(and(
      eq(cars.id, carId),
      sql`${cars.deletedAt} IS NULL`,
      eq(cars.adminStatus, 'approved'),
      eq(users.accountStatus, 'active'),
    ))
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
  await purgeExpiredArchivedCars();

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

  if (
    result.length === 0 ||
    !result[0].car.available ||
    result[0].car.deletedAt !== null ||
    result[0].car.adminStatus !== 'approved'
  ) {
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
    bookedDateRanges: bookedDateRanges.map((range) => ({
      startDate: normalizeDateOnly(range.startDate),
      endDate: normalizeDateOnly(range.endDate),
    })),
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
  await purgeExpiredArchivedCars(ownerId);

  const ownerResult = await db.select({ name: users.name })
    .from(users)
    .where(eq(users.id, ownerId))
    .limit(1);

  if (ownerResult.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Owner account not found');
  }

  const normalizedImages = resolveRequiredImages({
    imageUrl: data.imageUrl,
    imageUrls: data.imageUrls,
  });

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
    imageUrl: normalizedImages.imageUrl,
    imageUrls: normalizedImages.imageUrls,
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
    adminStatus: 'review',
    adminStatusReason: 'New listing is waiting for platform review.',
    featuredByAdmin: false,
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
  await purgeExpiredArchivedCars(ownerId);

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

  const normalizedImages = resolveOptionalImages({
    imageUrl: data.imageUrl,
    imageUrls: data.imageUrls,
  });

  if (normalizedImages.imageUrl !== undefined) {
    updates.imageUrl = normalizedImages.imageUrl;
  }

  if (normalizedImages.imageUrls !== undefined) {
    updates.imageUrls = normalizedImages.imageUrls;
  }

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

  const moderationSensitiveUpdate =
    data.make !== undefined ||
    data.model !== undefined ||
    data.year !== undefined ||
    data.imageUrl !== undefined ||
    data.imageUrls !== undefined ||
    data.location !== undefined ||
    data.city !== undefined ||
    data.description !== undefined ||
    data.pricePerDay !== undefined ||
    data.features !== undefined ||
    data.transmission !== undefined ||
    data.fuelType !== undefined ||
    data.seats !== undefined ||
    data.driverOption !== undefined ||
    data.cargoVolumeL !== undefined ||
    data.trunkDepthCm !== undefined ||
    data.trunkWidthCm !== undefined ||
    data.trunkHeightCm !== undefined ||
    data.seatsFoldFlat !== undefined;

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

  if (moderationSensitiveUpdate && existing[0].adminStatus === 'approved') {
    updates.adminStatus = 'review';
    updates.adminStatusReason = 'Listing changes are waiting for platform review.';
  }

  const result = await db.update(cars)
    .set(updates)
    .where(eq(cars.id, carId))
    .returning();

  return mapCarRecordToApiCar(result[0]);
}

/**
 * Restore an archived car listing if it is still within the 90-day archive window.
 */
export async function restoreCar(carId: string, ownerId: string) {
  await purgeExpiredArchivedCars(ownerId);

  const existing = await db.select({
    id: cars.id,
    ownerId: cars.ownerId,
    deletedAt: cars.deletedAt,
  })
    .from(cars)
    .where(eq(cars.id, carId))
    .limit(1);

  if (existing.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Archived listing not found');
  }

  const car = existing[0];

  if (car.ownerId !== ownerId) {
    throw new AppError(403, 'NOT_OWNER', 'You can only restore your own listings');
  }

  if (car.deletedAt === null) {
    throw new AppError(409, 'CONFLICT', 'Listing is not archived');
  }

  if (car.deletedAt.getTime() < archiveCutoffDate().getTime()) {
    throw new AppError(410, 'ARCHIVE_EXPIRED', 'This archived listing is no longer available for restoration');
  }

  const result = await db.update(cars)
    .set({
      deletedAt: null,
      available: true,
      updatedAt: new Date(),
    })
    .where(eq(cars.id, carId))
    .returning();

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Archived listing not found');
  }

  return mapCarRecordToApiCar(result[0]);
}

/**
 * Soft-delete a car listing. Sets deleted_at instead of removing the row,
 * preserving booking and message history. Blocks deletion when active
 * (pending or approved) bookings exist.
 */
export async function deleteCar(carId: string, ownerId: string) {
  await purgeExpiredArchivedCars(ownerId);

  const existing = await db.select({ ownerId: cars.ownerId, deletedAt: cars.deletedAt })
    .from(cars)
    .where(eq(cars.id, carId))
    .limit(1);

  if (existing.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }

  if (existing[0].deletedAt !== null) {
    throw new AppError(409, 'CONFLICT', 'Listing is already archived');
  }

  if (existing[0].ownerId !== ownerId) {
    throw new AppError(403, 'NOT_OWNER', 'You can only delete your own listings');
  }

  const today = todayDateOnly();

  const blockingBookings = await db.select({
    id: bookings.id,
    status: bookings.status,
    endDate: bookings.endDate,
  })
    .from(bookings)
    .where(and(
      eq(bookings.carId, carId),
      sql`(
        ${bookings.status} = 'pending'
        OR (${bookings.status} = 'approved' AND ${bookings.endDate} > ${today})
      )`,
    ))
    .limit(1);

  if (blockingBookings.length > 0) {
    throw new AppError(
      409,
      'CONFLICT',
      'Cannot archive a listing with pending requests or ongoing/upcoming approved bookings.'
    );
  }

  await db.update(cars)
    .set({
      deletedAt: new Date(),
      available: false,
      updatedAt: new Date(),
    })
    .where(eq(cars.id, carId));

  return {
    deleted: true,
    archived: true,
    retentionDays: ARCHIVE_RETENTION_DAYS,
  };
}

/**
 * Search cars with filters. Used by the inventory/search endpoints.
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
  await purgeExpiredArchivedCars();

  const conditions = [];

    conditions.push(sql`${cars.deletedAt} IS NULL`);

  if (filters.available !== false) {
    conditions.push(eq(cars.available, true));
  }

  conditions.push(eq(cars.adminStatus, 'approved'));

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
    .where(and(whereClause, eq(users.accountStatus, 'active')))
    .orderBy(orderClause)
    .limit(limit)
    .offset(offset);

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
