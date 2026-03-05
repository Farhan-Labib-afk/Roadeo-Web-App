import type { Car, CargoPreset } from "../types";
import {
  deriveCargoPresetsForCar,
  evaluateCargoFit,
  hasActiveCargoFilters,
  type CargoFitStatus,
} from "../utils/cargoFit";
import { getCars } from "../utils/mockData";

export type DriverMode = "with" | "without";
export type TravelZone = "city" | "province" | "canada" | "unsure";
export type SortMode = "recommended" | "price_low" | "price_high" | "rating";
export type CarTypeFilter = "all" | "sedan" | "suv" | "luxury";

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
  maxTravelZone: Exclude<TravelZone, "unsure">;
  driverAvailable: boolean;
  carType: Exclude<CarTypeFilter, "all">;
  badges: string[];
  cargoPresets: CargoPreset[];
  cargoFitStatus: CargoFitStatus;
  cargoFitReasons: string[];
};

export type InventoryTraits = {
  includedKmPerDay: number;
  maxTravelZone: Exclude<TravelZone, "unsure">;
  driverAvailable: boolean;
  rating: number;
  reviewCount: number;
  carType: Exclude<CarTypeFilter, "all">;
  zoneBadge: string;
  badges: string[];
};

export type InventoryResult = {
  compatible: InventoryItem[];
  incompatible: InventoryItem[];
  hiddenByZoneCount: number;
  hiddenByCargoCount: number;
  totalAvailable: number;
};

export const FALLBACK_IMAGES = [
  "https://images.unsplash.com/photo-1493238792000-8113da705763?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1542282088-fe8426682b8f?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1551830820-330a71b99659?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1200&q=80",
];

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function hash(value: string): number {
  let out = 0;
  for (let i = 0; i < value.length; i += 1) {
    out = (out * 31 + value.charCodeAt(i)) % 100000;
  }
  return Math.abs(out);
}

export function zoneRank(zone: Exclude<TravelZone, "unsure">): number {
  if (zone === "city") return 0;
  if (zone === "province") return 1;
  return 2;
}

export function inferCarType(car: Car): Exclude<CarTypeFilter, "all"> {
  const title = `${car.make} ${car.model}`.toLowerCase();
  if (
    car.pricePerDay >= 100 ||
    title.includes("tesla") ||
    title.includes("bmw") ||
    title.includes("mercedes")
  ) {
    return "luxury";
  }
  if (
    car.seats >= 6 ||
    title.includes("suv") ||
    title.includes("cr-v") ||
    title.includes("sportage") ||
    title.includes("cx-")
  ) {
    return "suv";
  }
  return "sedan";
}

export function getFallbackImage(index = 0): string {
  return FALLBACK_IMAGES[index % FALLBACK_IMAGES.length];
}

export function deriveInventoryTraits(car: Car): InventoryTraits {
  const seed = hash(car.id);
  const maxTravelZone: Exclude<TravelZone, "unsure"> =
    seed % 3 === 0 ? "city" : seed % 3 === 1 ? "province" : "canada";
  const includedKmPerDay = 170 + (seed % 5) * 25;
  const driverOption = car.driverOption ?? (seed % 2 === 0 ? "both" : "without");
  const driverAvailable = driverOption !== "without";
  const driverBadge =
    driverOption === "both"
      ? "With or without driver"
      : driverOption === "with"
        ? "With driver only"
        : "Without driver only";
  const rating = Number((4.6 + (seed % 4) * 0.1).toFixed(1));
  const reviewCount = 28 + (seed % 170);
  const carType = inferCarType(car);
  const zoneBadge =
    maxTravelZone === "canada"
      ? "Canada allowed"
      : maxTravelZone === "province"
        ? "Within province"
        : "Within city";

  return {
    includedKmPerDay,
    maxTravelZone,
    driverAvailable,
    rating,
    reviewCount,
    carType,
    zoneBadge,
    badges: [`${includedKmPerDay} km/day included`, zoneBadge, driverBadge],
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
    cargoFitStatus: "match",
    cargoFitReasons: [],
  };
}

function sortItems(items: InventoryItem[], sort: SortMode): InventoryItem[] {
  const next = [...items];
  if (sort === "price_low") {
    return next.sort((a, b) => a.car.pricePerDay - b.car.pricePerDay);
  }
  if (sort === "price_high") {
    return next.sort((a, b) => b.car.pricePerDay - a.car.pricePerDay);
  }
  if (sort === "rating") {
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
  return item.car.city.toLowerCase().includes(query) || item.location.toLowerCase().includes(query);
}

function matchesDriver(item: InventoryItem, mode: DriverMode): boolean {
  if (mode === "with") return item.driverAvailable;
  return true;
}

function matchesPrice(item: InventoryItem, priceMax?: number): boolean {
  if (!priceMax || priceMax <= 0) return true;
  return item.car.pricePerDay <= priceMax;
}

function matchesCarType(item: InventoryItem, carType?: CarTypeFilter): boolean {
  if (!carType || carType === "all") return true;
  return item.carType === carType;
}

function splitByZone(
  items: InventoryItem[],
  travelZone?: TravelZone,
): { compatible: InventoryItem[]; incompatible: InventoryItem[] } {
  if (!travelZone || travelZone === "unsure") {
    return { compatible: items, incompatible: [] };
  }

  const targetRank = zoneRank(travelZone);
  const compatible = items.filter((item) => zoneRank(item.maxTravelZone) >= targetRank);
  const incompatible = items.filter((item) => zoneRank(item.maxTravelZone) < targetRank);
  return { compatible, incompatible };
}

/*
  PostgreSQL/API handoff note:
  Replace this function body with an API call like:
  GET /api/inventory?city=...&from=...&to=...&driver=...&zone=...
  and map DB rows into the same InventoryResult shape.
*/
export async function fetchCarInventory(filters: InventoryFilters): Promise<InventoryResult> {
  await wait(280);

  const filtersWithCargo = {
    cargoPreset: filters.cargoPreset || null,
    minCargoVolumeL: filters.minCargoVolumeL ?? null,
    requiresSeatsFoldFlat: filters.requiresSeatsFoldFlat ?? null,
  };

  const cargoFiltersActive = hasActiveCargoFilters(filtersWithCargo);

  const carsWithCargo = getCars()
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
    ? carsWithCargo.filter((item) => item.cargoFitStatus !== "no_match")
    : carsWithCargo;
  const cargoIncompatible = cargoFiltersActive
    ? carsWithCargo.filter((item) => item.cargoFitStatus === "no_match")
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
