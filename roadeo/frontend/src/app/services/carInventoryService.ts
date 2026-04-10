import type { Car, CargoPreset, Review } from '../types';
import {
  deriveCargoPresetsForCar,
  evaluateCargoFit,
  hasActiveCargoFilters,
  type CargoFitStatus,
} from '../utils/cargoFit';
import { normalizeDateOnly } from '../utils/dateOnly';

export type DriverMode = 'with' | 'without';
export type TravelZone = 'city' | 'province' | 'canada' | 'unsure';
export type SortMode = 'recommended' | 'price_low' | 'price_high' | 'rating';
export type CarTypeFilter = 'all' | 'sedan' | 'suv' | 'luxury';

export type InventoryFilters = {
  city?: string;
  from?: string;
  to?: string;
  driverMode: DriverMode;
  travelZone?: TravelZone;
  dailyKmEstimate?: number;
  totalKmEstimate?: number;
  cargoPreset?: CargoPreset;
  minCargoVolumeL?: number;
  requiresSeatsFoldFlat?: boolean;
  priceMax?: number;
  carType?: CarTypeFilter;
  sort: SortMode;
};

export type InventoryItem = {
  id: string;
  car: Car;
  imageUrl: string;
  title: string;
  location: string;
  rating: number;
  reviewCount: number;
  includedKmPerDay: number;
  maxTravelZone: Exclude<TravelZone, 'unsure'>;
  driverAvailable: boolean;
  carType: Exclude<CarTypeFilter, 'all'>;
  badges: string[];
  cargoPresets: CargoPreset[];
  cargoFitStatus: CargoFitStatus;
  cargoFitReasons: string[];
};

export type InventoryTraits = {
  includedKmPerDay: number;
  maxTravelZone: Exclude<TravelZone, 'unsure'>;
  driverAvailable: boolean;
  rating: number;
  reviewCount: number;
  carType: Exclude<CarTypeFilter, 'all'>;
  zoneBadge: string;
  badges: string[];
};

export type InventoryBookedDateRange = {
  startDate: string;
  endDate: string;
};

export type InventoryOwnerSummary = {
  id: string;
  name: string;
  location?: string;
  ratingAvg?: number;
  ratingCount?: number;
  memberSince?: string;
};

export type InventoryDetail = {
  car: Car;
  owner: InventoryOwnerSummary;
  traits: InventoryTraits;
  cargoPresets: CargoPreset[];
  bookedDateRanges: InventoryBookedDateRange[];
  reviews?: Review[];
  carRatingAvg?: number;
  carRatingCount?: number;
};

export type InventoryResult = {
  compatible: InventoryItem[];
  incompatible: InventoryItem[];
  hiddenByZoneCount: number;
  hiddenByCargoCount: number;
  totalAvailable: number;
};

export type CargoAssistantFilters = {
  cargoPreset?: CargoPreset | null;
  minCargoVolumeL?: number | null;
  requiresSeatsFoldFlat?: boolean | null;
};

export type CargoAssistantResult = {
  valid: boolean;
  message: string;
  summary?: string;
  filters: CargoAssistantFilters;
  source: 'ai' | 'fallback';
  fallbackReason?: string;
};

const DEFAULT_API_BASE_URL =
  typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000';

export const FALLBACK_IMAGES = [
  'https://images.unsplash.com/photo-1493238792000-8113da705763?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1542282088-fe8426682b8f?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1551830820-330a71b99659?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1200&q=80',
];

function getApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL as string | undefined;
  return (envUrl && envUrl.trim() ? envUrl : DEFAULT_API_BASE_URL).replace(/\/$/, '');
}

function buildApiUrl(path: string): string {
  return new URL(path, getApiBaseUrl()).toString();
}

function buildInventoryQuery(filters: InventoryFilters): string {
  const url = new URL('/api/inventory', getApiBaseUrl());

  if (filters.city?.trim()) url.searchParams.set('city', filters.city.trim());
  if (filters.from?.trim()) url.searchParams.set('from', filters.from.trim());
  if (filters.to?.trim()) url.searchParams.set('to', filters.to.trim());
  if (filters.driverMode) url.searchParams.set('driverMode', filters.driverMode);
  if (filters.travelZone) url.searchParams.set('travelZone', filters.travelZone);
  if (filters.dailyKmEstimate) url.searchParams.set('dailyKmEstimate', String(filters.dailyKmEstimate));
  if (filters.totalKmEstimate) url.searchParams.set('totalKmEstimate', String(filters.totalKmEstimate));
  if (filters.cargoPreset) url.searchParams.set('cargoPreset', filters.cargoPreset);
  if (filters.minCargoVolumeL) url.searchParams.set('minCargoVolumeL', String(filters.minCargoVolumeL));
  if (filters.requiresSeatsFoldFlat !== undefined) {
    url.searchParams.set('requiresSeatsFoldFlat', String(filters.requiresSeatsFoldFlat));
  }
  if (filters.priceMax) url.searchParams.set('priceMax', String(filters.priceMax));
  if (filters.carType) url.searchParams.set('carType', filters.carType);
  if (filters.sort) url.searchParams.set('sort', filters.sort);

  return url.toString();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function unwrapDataEnvelope(value: unknown): unknown {
  const record = asRecord(value);
  return record?.data !== undefined ? record.data : value;
}

function readString(value: unknown, field: string): string {
  if (typeof value === 'string') return value;
  throw new Error(`Invalid inventory detail payload: expected string for ${field}`);
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function readNumber(value: unknown, field: string): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  throw new Error(`Invalid inventory detail payload: expected number for ${field}`);
}

function readOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  return undefined;
}

function readBoolean(value: unknown, field: string): boolean {
  if (typeof value === 'boolean') return value;
  throw new Error(`Invalid inventory detail payload: expected boolean for ${field}`);
}

async function parseJsonResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function normalizeInventoryCar(value: unknown): Car {
  const record = asRecord(value);
  if (!record) {
    throw new Error('Invalid inventory detail payload: expected object');
  }

  const owner = asRecord(record.owner);
  const ownerName =
    readOptionalString(record.ownerName) ??
    readOptionalString(record.ownerNameSnapshot) ??
    readOptionalString(owner?.name);

  const imageUrl = readOptionalString(record.imageUrl) ?? getFallbackImage(0);
  const createdAt = readOptionalString(record.createdAt) ?? new Date(0).toISOString();

  if (!ownerName) {
    throw new Error('Invalid inventory detail payload: missing owner name');
  }

  return {
    id: readString(record.id, 'car.id'),
    ownerId: readString(record.ownerId, 'car.ownerId'),
    ownerName,
    make: readString(record.make, 'car.make'),
    model: readString(record.model, 'car.model'),
    year: readNumber(record.year, 'car.year'),
    imageUrl,
    imageUrls: Array.isArray(record.imageUrls)
      ? record.imageUrls.filter((item): item is string => typeof item === 'string')
      : undefined,
    pricePerDay: readNumber(record.pricePerDay, 'car.pricePerDay'),
    location: readString(record.location, 'car.location'),
    city: readString(record.city, 'car.city'),
    transmission: readString(record.transmission, 'car.transmission') as Car['transmission'],
    fuelType: readString(record.fuelType, 'car.fuelType') as Car['fuelType'],
    seats: readNumber(record.seats, 'car.seats'),
    driverOption: readOptionalString(record.driverOption) as Car['driverOption'],
    cargoVolumeL: readNumber(record.cargoVolumeL, 'car.cargoVolumeL'),
    trunkDepthCm: readNumber(record.trunkDepthCm, 'car.trunkDepthCm'),
    trunkWidthCm: readNumber(record.trunkWidthCm, 'car.trunkWidthCm'),
    trunkHeightCm: readNumber(record.trunkHeightCm, 'car.trunkHeightCm'),
    seatsFoldFlat: readBoolean(record.seatsFoldFlat, 'car.seatsFoldFlat'),
    description: readString(record.description, 'car.description'),
    available: readBoolean(record.available, 'car.available'),
    adminStatus:
      record.adminStatus === 'approved' ||
      record.adminStatus === 'review' ||
      record.adminStatus === 'hidden'
        ? record.adminStatus
        : undefined,
    adminStatusReason: readOptionalString(record.adminStatusReason),
    featuredByAdmin: typeof record.featuredByAdmin === 'boolean' ? record.featuredByAdmin : undefined,
    features: Array.isArray(record.features)
      ? record.features.filter((item): item is string => typeof item === 'string')
      : [],
    createdAt,
  };
}

function normalizeInventoryOwner(
  value: unknown,
  car: Car,
): InventoryOwnerSummary {
  const record = asRecord(value);

  return {
    id: readOptionalString(record?.id) ?? car.ownerId,
    name: readOptionalString(record?.name) ?? car.ownerName,
    location: readOptionalString(record?.location),
    ratingAvg: readOptionalNumber(record?.ratingAvg),
    ratingCount: readOptionalNumber(record?.ratingCount),
    memberSince: readOptionalString(record?.memberSince),
  };
}

function normalizeBookedDateRanges(value: unknown): InventoryBookedDateRange[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      const record = asRecord(item);
      if (!record) return null;

      try {
        return {
          startDate: normalizeDateOnly(readString(record.startDate, 'bookedDateRanges.startDate')),
          endDate: normalizeDateOnly(readString(record.endDate, 'bookedDateRanges.endDate')),
        };
      } catch {
        return null;
      }
    })
    .filter((item): item is InventoryBookedDateRange => item !== null);
}

function normalizeTraits(value: unknown, car: Car): InventoryTraits {
  const record = asRecord(value);
  if (!record) return deriveInventoryTraits(car);

  try {
    return {
      includedKmPerDay: readNumber(record.includedKmPerDay, 'traits.includedKmPerDay'),
      maxTravelZone: readString(record.maxTravelZone, 'traits.maxTravelZone') as InventoryTraits['maxTravelZone'],
      driverAvailable: readBoolean(record.driverAvailable, 'traits.driverAvailable'),
      rating: readNumber(record.rating, 'traits.rating'),
      reviewCount: readNumber(record.reviewCount, 'traits.reviewCount'),
      carType: readString(record.carType, 'traits.carType') as InventoryTraits['carType'],
      zoneBadge: readOptionalString(record.zoneBadge) ?? '',
      badges: Array.isArray(record.badges)
        ? record.badges.filter((item): item is string => typeof item === 'string')
        : [],
    };
  } catch {
    return deriveInventoryTraits(car);
  }
}

function normalizeCargoPresets(value: unknown, car: Car): CargoPreset[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is CargoPreset =>
      item === 'carry_on_2' || item === 'suitcase_large_3' || item === 'stroller');
  }

  return deriveCargoPresetsForCar(car);
}

function normalizeInventoryItem(value: unknown): InventoryItem {
  const record = asRecord(value);
  if (!record) {
    throw new Error('Invalid inventory result payload: expected object');
  }

  const car = normalizeInventoryCar(record.car ?? record);
  const traits = normalizeTraits(record.traits, car);

  return {
    id: readOptionalString(record.id) ?? car.id,
    car,
    imageUrl: readOptionalString(record.imageUrl) ?? car.imageUrl ?? getFallbackImage(0),
    title: readOptionalString(record.title) ?? `${car.make} ${car.model} ${car.year}`,
    location: readOptionalString(record.location) ?? (car.location || car.city),
    rating: readOptionalNumber(record.rating) ?? traits.rating,
    reviewCount: readOptionalNumber(record.reviewCount) ?? traits.reviewCount,
    includedKmPerDay: readOptionalNumber(record.includedKmPerDay) ?? traits.includedKmPerDay,
    maxTravelZone: (readOptionalString(record.maxTravelZone) as InventoryItem['maxTravelZone'] | undefined) ?? traits.maxTravelZone,
    driverAvailable: typeof record.driverAvailable === 'boolean' ? record.driverAvailable : traits.driverAvailable,
    carType: (readOptionalString(record.carType) as InventoryItem['carType'] | undefined) ?? traits.carType,
    badges: Array.isArray(record.badges)
      ? record.badges.filter((item): item is string => typeof item === 'string')
      : traits.badges,
    cargoPresets: normalizeCargoPresets(record.cargoPresets, car),
    cargoFitStatus: (readOptionalString(record.cargoFitStatus) as CargoFitStatus | undefined) ?? 'match',
    cargoFitReasons: Array.isArray(record.cargoFitReasons)
      ? record.cargoFitReasons.filter((item): item is string => typeof item === 'string')
      : [],
  };
}

function normalizeInventoryResultResponse(payload: unknown): InventoryResult | null {
  const unwrapped = unwrapDataEnvelope(payload);
  const record = asRecord(unwrapped);
  if (!record || !Array.isArray(record.compatible) || !Array.isArray(record.incompatible)) {
    return null;
  }

  return {
    compatible: record.compatible.map(normalizeInventoryItem),
    incompatible: record.incompatible.map(normalizeInventoryItem),
    hiddenByZoneCount: readOptionalNumber(record.hiddenByZoneCount) ?? 0,
    hiddenByCargoCount: readOptionalNumber(record.hiddenByCargoCount) ?? 0,
    totalAvailable: readOptionalNumber(record.totalAvailable) ?? 0,
  };
}

function normalizeCargoAssistantFilters(value: unknown): CargoAssistantFilters {
  const record = asRecord(value);

  return {
    cargoPreset:
      record?.cargoPreset === 'carry_on_2' ||
      record?.cargoPreset === 'suitcase_large_3' ||
      record?.cargoPreset === 'stroller'
        ? record.cargoPreset
        : null,
    minCargoVolumeL: readOptionalNumber(record?.minCargoVolumeL) ?? null,
    requiresSeatsFoldFlat:
      typeof record?.requiresSeatsFoldFlat === 'boolean' ? record.requiresSeatsFoldFlat : null,
  };
}

function normalizeCargoAssistantResponse(payload: unknown): CargoAssistantResult {
  const unwrapped = unwrapDataEnvelope(payload);
  const record = asRecord(unwrapped);

  if (!record || typeof record.valid !== 'boolean' || typeof record.message !== 'string') {
    throw new Error('Invalid cargo assistant payload');
  }

  const source = record.source === 'ai' ? 'ai' : 'fallback';

  return {
    valid: record.valid,
    message: record.message.trim(),
    summary: readOptionalString(record.summary),
    filters: normalizeCargoAssistantFilters(record.filters),
    source,
    fallbackReason: readOptionalString(record.fallbackReason),
  };
}

function normalizeInventoryListResponse(payload: unknown): Car[] {
  const unwrapped = unwrapDataEnvelope(payload);
  const record = asRecord(unwrapped);
  const rawCars = record?.cars ?? unwrapped;

  if (!Array.isArray(rawCars)) {
    throw new Error('Invalid inventory list payload: expected array');
  }

  return rawCars
    .map((item) => {
      try {
        return normalizeInventoryCar(item);
      } catch {
        return null;
      }
    })
    .filter((item): item is Car => item !== null);
}

export function normalizeInventoryDetailResponse(payload: unknown): InventoryDetail {
  const unwrapped = unwrapDataEnvelope(payload);
  const record = asRecord(unwrapped);

  if (!record) {
    throw new Error('Invalid inventory detail payload: expected object');
  }

  const car = normalizeInventoryCar(record.car ?? record);

  return {
    car,
    owner: normalizeInventoryOwner(record.owner, car),
    traits: normalizeTraits(record.traits, car),
    cargoPresets: normalizeCargoPresets(record.cargoPresets, car),
    bookedDateRanges: normalizeBookedDateRanges(record.bookedDateRanges),
  };
}

function hash(value: string): number {
  let out = 0;
  for (let i = 0; i < value.length; i += 1) {
    out = (out * 31 + value.charCodeAt(i)) % 100000;
  }
  return Math.abs(out);
}

export function zoneRank(zone: Exclude<TravelZone, 'unsure'>): number {
  if (zone === 'city') return 0;
  if (zone === 'province') return 1;
  return 2;
}

export function inferCarType(car: Car): Exclude<CarTypeFilter, 'all'> {
  const title = `${car.make} ${car.model}`.toLowerCase();
  if (car.pricePerDay >= 100 || title.includes('tesla') || title.includes('bmw') || title.includes('mercedes')) {
    return 'luxury';
  }
  if (car.seats >= 6 || title.includes('suv') || title.includes('cr-v') || title.includes('sportage') || title.includes('cx-')) {
    return 'suv';
  }
  return 'sedan';
}

export function getFallbackImage(index = 0): string {
  return FALLBACK_IMAGES[index % FALLBACK_IMAGES.length];
}

export function deriveInventoryTraits(car: Car): InventoryTraits {
  const seed = hash(car.id);
  const maxTravelZone: Exclude<TravelZone, 'unsure'> =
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
  const rating = 0;
  const reviewCount = 0;
  const carType = inferCarType(car);
  const zoneBadge =
    maxTravelZone === 'canada' ? 'Canada allowed' : maxTravelZone === 'province' ? 'Within province' : 'Within city';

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

function toInventoryItem(car: Car, index: number): InventoryItem {
  const traits = deriveInventoryTraits(car);

  return {
    id: car.id,
    car,
    imageUrl: car.imageUrl || getFallbackImage(index),
    title: `${car.make} ${car.model} ${car.year}`,
    location: car.location || car.city,
    rating: traits.rating,
    reviewCount: traits.reviewCount,
    includedKmPerDay: traits.includedKmPerDay,
    maxTravelZone: traits.maxTravelZone,
    driverAvailable: traits.driverAvailable,
    carType: traits.carType,
    badges: traits.badges,
    cargoPresets: deriveCargoPresetsForCar(car),
    cargoFitStatus: 'match',
    cargoFitReasons: [],
  };
}

function sortItems(items: InventoryItem[], sort: SortMode): InventoryItem[] {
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

function matchesCity(item: InventoryItem, city?: string): boolean {
  if (!city?.trim()) return true;
  const query = city.trim().toLowerCase();
  return (
    item.car.city.toLowerCase().includes(query) ||
    item.location.toLowerCase().includes(query)
  );
}

function matchesDriver(item: InventoryItem, mode: DriverMode): boolean {
  if (mode === 'with') return item.driverAvailable;
  return true;
}

function matchesPrice(item: InventoryItem, priceMax?: number): boolean {
  if (!priceMax || priceMax <= 0) return true;
  return item.car.pricePerDay <= priceMax;
}

function matchesCarType(item: InventoryItem, carType?: CarTypeFilter): boolean {
  if (!carType || carType === 'all') return true;
  return item.carType === carType;
}

function splitByZone(items: InventoryItem[], travelZone?: TravelZone): { compatible: InventoryItem[]; incompatible: InventoryItem[] } {
  if (!travelZone || travelZone === 'unsure') {
    return { compatible: items, incompatible: [] };
  }

  const targetRank = zoneRank(travelZone);
  const compatible = items.filter((item) => zoneRank(item.maxTravelZone) >= targetRank);
  const incompatible = items.filter((item) => zoneRank(item.maxTravelZone) < targetRank);
  return { compatible, incompatible };
}

export async function fetchCarInventory(filters: InventoryFilters): Promise<InventoryResult> {
  const filtersWithCargo = {
    cargoPreset: filters.cargoPreset || null,
    minCargoVolumeL: filters.minCargoVolumeL ?? null,
    requiresSeatsFoldFlat: filters.requiresSeatsFoldFlat ?? null,
  };

  const cargoFiltersActive = hasActiveCargoFilters(filtersWithCargo);
  const response = await fetch(buildInventoryQuery(filters), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  const payload = await parseJsonResponse(response);
  if (!response.ok) {
    throw new Error(`Inventory search request failed with status ${response.status}`);
  }

  const backendResult = normalizeInventoryResultResponse(payload);
  if (backendResult) {
    return backendResult;
  }

  const fetchedCars = normalizeInventoryListResponse(payload);

  const carsWithCargo = fetchedCars
    .filter((car) => car.available)
    .map((car, index) => toInventoryItem(car, index))
    .filter((item) => matchesCity(item, filters.city))
    .filter((item) => matchesDriver(item, filters.driverMode))
    .filter((item) => matchesPrice(item, filters.priceMax))
    .filter((item) => matchesCarType(item, filters.carType))
    .map((item) => {
      const cargoFit = evaluateCargoFit(item.car, filtersWithCargo);
      return {
        ...item,
        cargoFitStatus: cargoFit.status,
        cargoFitReasons: cargoFit.reasons,
      };
    });

  const cargoCompatible = cargoFiltersActive
    ? carsWithCargo.filter((item) => item.cargoFitStatus !== 'no_match')
    : carsWithCargo;
  const cargoIncompatible = cargoFiltersActive
    ? carsWithCargo.filter((item) => item.cargoFitStatus === 'no_match')
    : [];

  const { compatible, incompatible } = splitByZone(cargoCompatible, filters.travelZone);
  const allIncompatible = [...incompatible, ...cargoIncompatible];

  return {
    compatible: sortItems(compatible, filters.sort),
    incompatible: sortItems(allIncompatible, filters.sort),
    hiddenByZoneCount: incompatible.length,
    hiddenByCargoCount: cargoIncompatible.length,
    totalAvailable: carsWithCargo.length,
  };
}

export async function interpretCargoAssistantPrompt(prompt: string): Promise<CargoAssistantResult> {
  const response = await fetch(buildApiUrl('/api/inventory/interpret-cargo'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt }),
  });

  const payload = await parseJsonResponse(response);

  if (!response.ok) {
    const errorRecord = asRecord(asRecord(payload)?.error);
    const message = readOptionalString(errorRecord?.message);
    throw new Error(message || `Cargo assistant request failed with status ${response.status}`);
  }

  return normalizeCargoAssistantResponse(payload);
}

export async function fetchInventoryCarDetail(
  carId: string,
  options: { signal?: AbortSignal } = {},
): Promise<InventoryDetail> {
  const response = await fetch(buildApiUrl(`/api/inventory/${carId}`), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: options.signal,
  });

  const payload = await parseJsonResponse(response);

  if (!response.ok) {
    throw new Error(`Inventory detail request failed with status ${response.status}`);
  }

  return normalizeInventoryDetailResponse(payload);
}
