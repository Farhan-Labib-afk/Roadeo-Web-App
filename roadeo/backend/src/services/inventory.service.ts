import { and, eq, sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { bookings, cars, users, userProfiles } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  deriveCargoPresetsForCar,
  evaluateCargoFit,
  hasActiveCargoFilters,
  type CargoFitFilters,
  type CargoFitStatus,
  type CargoPreset,
} from './cargoFit.service.js';
import { mapCarRecordToApiCar } from './car.mapper.js';
import { getCarReviews } from './review.service.js';

export type CarType = 'sedan' | 'suv' | 'luxury';
type TravelZone = 'city' | 'province' | 'canada';

export type InventoryTraits = {
  includedKmPerDay: number;
  maxTravelZone: TravelZone;
  driverAvailable: boolean;
  rating: number;
  reviewCount: number;
  carType: CarType;
  zoneBadge: string;
  badges: string[];
};

export type InventorySearchFilters = {
  city?: string;
  from?: string;
  to?: string;
  driverMode?: 'with' | 'without';
  travelZone?: TravelZone | 'unsure';
  dailyKmEstimate?: number;
  totalKmEstimate?: number;
  cargoPreset?: CargoPreset;
  minCargoVolumeL?: number;
  requiresSeatsFoldFlat?: boolean;
  priceMax?: number;
  carType?: CarType | 'all';
  sort?: 'recommended' | 'price_low' | 'price_high' | 'rating';
  featured?: boolean;
  page?: number;
  limit?: number;
};

type InventoryCarRecord = typeof cars.$inferSelect;

type InventoryItem = {
  id: string;
  car: ReturnType<typeof mapCarRecordToApiCar>;
  imageUrl: string;
  title: string;
  location: string;
  rating: number;
  reviewCount: number;
  includedKmPerDay: number;
  maxTravelZone: TravelZone;
  driverAvailable: boolean;
  carType: CarType;
  badges: string[];
  cargoPresets: CargoPreset[];
  cargoFitStatus: CargoFitStatus;
  cargoFitReasons: string[];
};

/**
 * Deterministic hash for a string. Used to preserve the current
 * stable pseudo-random frontend traits without a ratings table.
 */
function hash(value: string): number {
  let out = 0;
  for (let i = 0; i < value.length; i += 1) {
    out = (out * 31 + value.charCodeAt(i)) % 100000;
  }
  return Math.abs(out);
}

function zoneRank(zone: TravelZone): number {
  if (zone === 'city') return 0;
  if (zone === 'province') return 1;
  return 2;
}

/**
 * Infer the car type category from make/model/price/seats.
 */
export function inferCarType(car: {
  make: string;
  model: string;
  pricePerDay: string | number;
  seats: number;
}): CarType {
  const title = `${car.make} ${car.model}`.toLowerCase();
  const price = typeof car.pricePerDay === 'string' ? parseFloat(car.pricePerDay) : car.pricePerDay;

  if (
    price >= 100 ||
    title.includes('tesla') ||
    title.includes('bmw') ||
    title.includes('mercedes')
  ) {
    return 'luxury';
  }

  if (
    car.seats >= 6 ||
    title.includes('suv') ||
    title.includes('cr-v') ||
    title.includes('sportage') ||
    title.includes('cx-')
  ) {
    return 'suv';
  }

  return 'sedan';
}

/**
 * Derive inventory-level traits for a car. Uses real owner rating
 * values when available and deterministic values otherwise.
 */
export function deriveInventoryTraits(car: {
  id: string;
  make: string;
  model: string;
  pricePerDay: string | number;
  seats: number;
  driverOption: string | null;
  featuredByAdmin?: boolean;
}, ownerData?: {
  ratingAvg: string | number | null;
  ratingCount: number | null;
}): InventoryTraits {
  const seed = hash(car.id);
  const maxTravelZone: TravelZone =
    seed % 3 === 0 ? 'city' : seed % 3 === 1 ? 'province' : 'canada';
  const includedKmPerDay = 170 + (seed % 5) * 25;
  const driverOption = car.driverOption ?? (seed % 2 === 0 ? 'both' : 'without');
  const driverAvailable = driverOption !== 'without';
  const driverBadge =
    driverOption === 'both'
      ? 'With or without driver'
      : driverOption === 'with'
        ? 'With driver only'
        : 'Without driver only';

  const rating = ownerData?.ratingAvg !== null && ownerData?.ratingAvg !== undefined
    ? Number(Number(ownerData.ratingAvg).toFixed(1))
    : 0;
  const reviewCount = ownerData?.ratingCount ?? 0;
  const carType = inferCarType(car);
  const zoneBadge =
    maxTravelZone === 'canada'
      ? 'Canada allowed'
      : maxTravelZone === 'province'
        ? 'Within province'
        : 'Within city';

  return {
    includedKmPerDay,
    maxTravelZone,
    driverAvailable,
    rating,
    reviewCount,
    carType,
    zoneBadge,
    badges: [
      ...(car.featuredByAdmin ? ['Featured by Roadeo'] : []),
      `${includedKmPerDay} km/day included`,
      zoneBadge,
      driverBadge,
    ],
  };
}

/**
 * Enrich a raw car row into traits and cargo presets. Shared between
 * public inventory list/detail and internal consumers.
 */
export function enrichInventoryItem(car: {
  id: string;
  make: string;
  model: string;
  year: number;
  pricePerDay: string | number;
  seats: number;
  driverOption: string | null;
  featuredByAdmin?: boolean;
  imageUrl: string;
  location: string;
  city: string;
  cargoVolumeL: number;
  trunkDepthCm: number;
  trunkWidthCm: number;
  trunkHeightCm: number;
  seatsFoldFlat: boolean;
}, ownerData?: {
  ratingAvg: string | number | null;
  ratingCount: number | null;
}): {
  traits: InventoryTraits;
  cargoPresets: CargoPreset[];
} {
  const traits = deriveInventoryTraits(car, ownerData);
  const cargoPresets = deriveCargoPresetsForCar({
    cargoVolumeL: car.cargoVolumeL,
    trunkDepthCm: car.trunkDepthCm,
    trunkWidthCm: car.trunkWidthCm,
    trunkHeightCm: car.trunkHeightCm,
  });

  return { traits, cargoPresets };
}

function sortInventoryItems(items: InventoryItem[], sort: InventorySearchFilters['sort']): InventoryItem[] {
  const next = [...items];
  if (sort === 'price_low') {
    return next.sort((a, b) => a.car.pricePerDay - b.car.pricePerDay);
  }
  if (sort === 'price_high') {
    return next.sort((a, b) => b.car.pricePerDay - a.car.pricePerDay);
  }
  if (sort === 'rating') {
    return next.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
  }

  return next.sort((a, b) => {
    const scoreA = a.rating * 20 + (a.driverAvailable ? 4 : 0) - a.car.pricePerDay * 0.04;
    const scoreB = b.rating * 20 + (b.driverAvailable ? 4 : 0) - b.car.pricePerDay * 0.04;
    return scoreB - scoreA;
  });
}

function isValidDateRange(from?: string, to?: string): { fromDate: Date; toDate: Date } | null {
  if (!from || !to) return null;
  const fromDate = new Date(from);
  const toDate = new Date(to);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime()) || toDate <= fromDate) {
    return null;
  }
  return { fromDate, toDate };
}

function normalizeDateOnly(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value;
}

type InventoryQueryRow = {
  car: InventoryCarRecord;
  ownerName: string;
  ownerLocation: string | null;
  ownerRatingAvg: string | null;
  ownerRatingCount: number | null;
  ownerAccountStatus: string;
  ownerCreatedAt: Date;
};

export function isInventoryCarPubliclyVisible(
  car: Pick<InventoryCarRecord, 'available' | 'deletedAt' | 'adminStatus'>,
  ownerAccountStatus?: string | null,
): boolean {
  return (
    car.available === true &&
    car.deletedAt === null &&
    car.adminStatus === 'approved' &&
    (ownerAccountStatus === undefined ||
      ownerAccountStatus === null ||
      ownerAccountStatus === 'active')
  );
}

function buildInventoryItem(row: InventoryQueryRow, cargoFilters: CargoFitFilters): InventoryItem {
  const { car, ownerName, ownerRatingAvg, ownerRatingCount } = row;
  const publicCar = mapCarRecordToApiCar(car, ownerName);
  const { traits, cargoPresets } = enrichInventoryItem(car, {
    ratingAvg: ownerRatingAvg,
    ratingCount: ownerRatingCount,
  });
  const cargoFit = evaluateCargoFit(car, cargoFilters);

  return {
    id: publicCar.id,
    car: publicCar,
    imageUrl: publicCar.imageUrl,
    title: `${publicCar.make} ${publicCar.model} ${publicCar.year}`,
    location: publicCar.location || publicCar.city,
    rating: traits.rating,
    reviewCount: traits.reviewCount,
    includedKmPerDay: traits.includedKmPerDay,
    maxTravelZone: traits.maxTravelZone,
    driverAvailable: traits.driverAvailable,
    carType: traits.carType,
    badges: traits.badges,
    cargoPresets,
    cargoFitStatus: cargoFit.status,
    cargoFitReasons: cargoFit.reasons,
  };
}

export async function searchInventory(filters: InventorySearchFilters) {
  const conditions = [
    sql`${cars.deletedAt} IS NULL`,
    eq(cars.available, true),
    eq(cars.adminStatus, 'approved'),
    eq(users.accountStatus, 'active'),
  ];

  const trimmedCity = filters.city?.trim();
  if (trimmedCity) {
    const cityPattern = `%${trimmedCity.toLowerCase()}%`;
    conditions.push(sql`
      LOWER(${cars.city}) LIKE ${cityPattern}
      OR LOWER(${cars.location}) LIKE ${cityPattern}
    `);
  }

  if (filters.driverMode === 'with') {
    conditions.push(sql`${cars.driverOption} = 'with' OR ${cars.driverOption} = 'both'`);
  }

  if (filters.priceMax !== undefined) {
    conditions.push(sql`${cars.pricePerDay} <= ${filters.priceMax}`);
  }

  const dateRange = isValidDateRange(filters.from, filters.to);
  if (dateRange) {
    conditions.push(sql`NOT EXISTS (
      SELECT 1
      FROM bookings b
      WHERE b.car_id = ${cars.id}
        AND b.status = 'approved'
        AND b.start_date < ${dateRange.toDate.toISOString().slice(0, 10)}
        AND b.end_date > ${dateRange.fromDate.toISOString().slice(0, 10)}
    )`);
  }

  const rows = await db.select({
    car: cars,
    ownerName: users.name,
    ownerLocation: userProfiles.location,
    ownerRatingAvg: userProfiles.ratingAvg,
    ownerRatingCount: userProfiles.ratingCount,
    ownerAccountStatus: users.accountStatus,
    ownerCreatedAt: users.createdAt,
  })
    .from(cars)
    .innerJoin(users, eq(cars.ownerId, users.id))
    .leftJoin(userProfiles, eq(cars.ownerId, userProfiles.userId))
    .where(and(...conditions));

  const cargoFilters: CargoFitFilters = {
    cargoPreset: filters.cargoPreset ?? null,
    minCargoVolumeL: filters.minCargoVolumeL ?? null,
    requiresSeatsFoldFlat: filters.requiresSeatsFoldFlat ?? null,
  };
  const cargoFiltersActive = hasActiveCargoFilters(cargoFilters);

  const visibleRows = rows.filter((row) =>
    isInventoryCarPubliclyVisible(row.car, row.ownerAccountStatus),
  );

  const baseItems = visibleRows
    .map((row) => buildInventoryItem(row, cargoFilters))
    .filter((item) => !filters.carType || filters.carType === 'all' || item.carType === filters.carType);

  const totalAvailable = baseItems.length;

  const cargoCompatible = cargoFiltersActive
    ? baseItems.filter((item) => item.cargoFitStatus !== 'no_match')
    : baseItems;
  const cargoIncompatible = cargoFiltersActive
    ? baseItems.filter((item) => item.cargoFitStatus === 'no_match')
    : [];

  const zoneCompatible = !filters.travelZone || filters.travelZone === 'unsure'
    ? cargoCompatible
    : cargoCompatible.filter((item) => zoneRank(item.maxTravelZone) >= zoneRank(filters.travelZone as TravelZone));
  const zoneIncompatible = !filters.travelZone || filters.travelZone === 'unsure'
    ? []
    : cargoCompatible.filter((item) => zoneRank(item.maxTravelZone) < zoneRank(filters.travelZone as TravelZone));

  const compatibleSorted = sortInventoryItems(zoneCompatible, filters.sort);
  const incompatibleSorted = sortInventoryItems([...zoneIncompatible, ...cargoIncompatible], filters.sort);

  const shouldPaginate = filters.page !== undefined || filters.limit !== undefined || filters.featured === true;
  const page = Math.max(filters.page ?? 1, 1);
  const limit = Math.min(filters.limit ?? (filters.featured ? 8 : compatibleSorted.length + incompatibleSorted.length || 20), 50);
  const mergedItems = [
    ...compatibleSorted.map((item) => ({ bucket: 'compatible' as const, item })),
    ...incompatibleSorted.map((item) => ({ bucket: 'incompatible' as const, item })),
  ];
  const offset = (page - 1) * limit;
  const pagedItems = shouldPaginate ? mergedItems.slice(offset, offset + limit) : mergedItems;

  return {
    compatible: pagedItems
      .filter((entry) => entry.bucket === 'compatible')
      .map((entry) => entry.item),
    incompatible: pagedItems
      .filter((entry) => entry.bucket === 'incompatible')
      .map((entry) => entry.item),
    hiddenByZoneCount: zoneIncompatible.length,
    hiddenByCargoCount: cargoIncompatible.length,
    totalAvailable,
    pagination: {
      page,
      limit,
      totalVisible: mergedItems.length,
      totalPages: mergedItems.length > 0 ? Math.ceil(mergedItems.length / limit) : 0,
      hasMore: shouldPaginate ? offset + limit < mergedItems.length : false,
    },
  };
}

export async function getInventoryDetail(carId: string) {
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
    .where(and(eq(cars.id, carId), eq(users.accountStatus, 'active')))
    .limit(1);

  if (
    result.length === 0 ||
    !isInventoryCarPubliclyVisible(result[0].car, 'active')
  ) {
    throw new AppError(404, 'NOT_FOUND', 'Car listing not found');
  }

  const { car, ownerName, ownerLocation, ownerRatingAvg, ownerRatingCount, ownerCreatedAt } = result[0];
  const [bookedDateRanges, carReviewData] = await Promise.all([
    db.select({
      startDate: bookings.startDate,
      endDate: bookings.endDate,
    })
      .from(bookings)
      .where(and(
        eq(bookings.carId, carId),
        eq(bookings.status, 'approved'),
      ))
      .orderBy(sql`${bookings.startDate} ASC`),
    getCarReviews(carId),
  ]);

  const { traits, cargoPresets } = enrichInventoryItem(car, {
    ratingAvg: ownerRatingAvg,
    ratingCount: ownerRatingCount,
  });

  return {
    car: mapCarRecordToApiCar(car, ownerName),
    owner: {
      id: car.ownerId,
      name: ownerName,
      location: ownerLocation ?? undefined,
      ratingAvg: ownerRatingAvg !== null ? Number(ownerRatingAvg) : undefined,
      ratingCount: ownerRatingCount ?? undefined,
      memberSince: ownerCreatedAt.toISOString(),
    },
    traits,
    cargoPresets,
    bookedDateRanges: bookedDateRanges.map((range) => ({
      startDate: normalizeDateOnly(range.startDate),
      endDate: normalizeDateOnly(range.endDate),
    })),
    reviews: carReviewData.reviews,
    carRatingAvg: carReviewData.ratingAvg,
    carRatingCount: carReviewData.ratingCount,
  };
}
