/**
 * Inventory-level enrichment service. Takes raw car + owner data from
 * the database and shapes it into the richer inventory contract that
 * frontends consume directly — traits, badges, cargo presets, and
 * car type classification.
 */

import { deriveCargoPresetsForCar, type CargoPreset } from './cargoFit.service.js';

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

/**
 * Deterministic hash for a string — used to generate stable pseudo-random
 * values from a car's ID when real preference data is not yet available.
 */
function hash(value: string): number {
  let out = 0;
  for (let i = 0; i < value.length; i += 1) {
    out = (out * 31 + value.charCodeAt(i)) % 100000;
  }
  return Math.abs(out);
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
 * Derive inventory-level traits for a car. Uses real owner profile data
 * when available, falling back to deterministic hash-based values for
 * fields that don't have real backend storage yet (km/day, travel zone).
 */
export function deriveInventoryTraits(car: {
  id: string;
  make: string;
  model: string;
  pricePerDay: string | number;
  seats: number;
  driverOption: string | null;
}, ownerData?: {
  ratingAvg: string | number | null;
  ratingCount: number | null;
}): InventoryTraits {
  const seed = hash(car.id);

  // Travel zone and km/day will come from owner preferences in the future.
  // Until then, derive stable values from the car ID.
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

  // Prefer real owner ratings when available
  const rating = ownerData?.ratingAvg
    ? Number(Number(ownerData.ratingAvg).toFixed(1))
    : Number((4.6 + (seed % 4) * 0.1).toFixed(1));
  const reviewCount = ownerData?.ratingCount ?? 28 + (seed % 170);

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
      `${includedKmPerDay} km/day included`,
      zoneBadge,
      driverBadge,
    ],
  };
}

/**
 * Enrich a raw car row into a full inventory item with traits and
 * cargo presets. Used by both search (list) and detail (single) paths.
 */
export function enrichInventoryItem(car: {
  id: string;
  make: string;
  model: string;
  year: number;
  pricePerDay: string | number;
  seats: number;
  driverOption: string | null;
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
