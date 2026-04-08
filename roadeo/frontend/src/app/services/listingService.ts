// Import Car type and auth token helper
import type { Car } from "../types";
import { readAuthToken } from "./authStorage";

/**
 * Base API URL
 */
const DEFAULT_API_BASE_URL =
  typeof window !== "undefined" ? window.location.origin : "http://localhost:4000";

/**
 * API error structure
 */
type ApiErrorEnvelope = {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
};

/**
 * Owner cars response
 */
type OwnerCarsEnvelope = {
  cars?: unknown;
};

/**
 * Estimate response (FIXED)
 */
type EstimateResponse = {
  cargoVolumeL: number;
  trunkDepthCm: number;
  trunkWidthCm: number;
  trunkHeightCm: number;
  seatsFoldFlat: boolean;
  features: string[];

  source?: string;
  vehicleLabel?: string;
  fallbackReason?: string;
};

/**
 * Listing payload
 */
export type ListingPayload = {
  make: string;
  model: string;
  year: number;
  imageUrl: string;
  imageUrls?: string[];
  pricePerDay: string;
  location: string;
  city: string;
  transmission: Car["transmission"];
  fuelType: Car["fuelType"];
  seats: number;
  driverOption?: Car["driverOption"];
  cargoVolumeL: number;
  trunkDepthCm: number;
  trunkWidthCm: number;
  trunkHeightCm: number;
  seatsFoldFlat: boolean;
  description: string;
  features: string[];
  available?: boolean;
};

/**
 * Custom API error
 */
export class ListingServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.name = "ListingServiceError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Helpers
 */
function getApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL as string | undefined;
  return (envUrl && envUrl.trim() ? envUrl : DEFAULT_API_BASE_URL).replace(/\/$/, "");
}

function buildUrl(path: string): string {
  return new URL(path, getApiBaseUrl()).toString();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function readString(value: unknown, field: string): string {
  if (typeof value === "string") return value;
  throw new Error(`Invalid listing payload: expected string for ${field}`);
}

function readNumber(value: unknown, field: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  throw new Error(`Invalid listing payload: expected number for ${field}`);
}

function readBoolean(value: unknown, field: string): boolean {
  if (typeof value === "boolean") return value;
  throw new Error(`Invalid listing payload: expected boolean for ${field}`);
}

function parseResponse(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function normalizeApiError(status: number, payload: unknown): ListingServiceError {
  const record = asRecord(payload) as ApiErrorEnvelope | null;
  const code = record?.error?.code ?? "REQUEST_FAILED";
  const message = record?.error?.message ?? `Request failed with status ${status}`;
  return new ListingServiceError(message, status, code, record?.error?.details);
}

function buildHeaders(token?: string): HeadersInit {
  const resolvedToken = token ?? readAuthToken();
  return {
    "Content-Type": "application/json",
    ...(resolvedToken ? { Authorization: `Bearer ${resolvedToken}` } : {}),
  };
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  token?: string
): Promise<T> {
  const response = await fetch(buildUrl(path), {
    ...init,
    headers: {
      ...buildHeaders(token),
      ...(init.headers ?? {}),
    },
  });

  const payload = parseResponse(await response.text());

  if (!response.ok) {
    throw normalizeApiError(response.status, payload);
  }

  return payload as T;
}

/**
 * Normalize Car
 */
function normalizeCar(value: unknown): Car {
  const record = asRecord(value);
  if (!record) throw new Error("Invalid listing payload");

  return {
    id: readString(record.id, "id"),
    ownerId: readString(record.ownerId, "ownerId"),
    ownerName: readOptionalString(record.ownerName) ?? "Unknown",
    make: readString(record.make, "make"),
    model: readString(record.model, "model"),
    year: readNumber(record.year, "year"),
    imageUrl: readString(record.imageUrl, "imageUrl"),
    imageUrls: Array.isArray(record.imageUrls) ? record.imageUrls as string[] : [],
    pricePerDay: readNumber(record.pricePerDay, "pricePerDay"),
    location: readString(record.location, "location"),
    city: readString(record.city, "city"),
    transmission: record.transmission as Car["transmission"],
    fuelType: record.fuelType as Car["fuelType"],
    seats: readNumber(record.seats, "seats"),
    driverOption: readOptionalString(record.driverOption) as Car["driverOption"] | undefined,
    cargoVolumeL: readNumber(record.cargoVolumeL, "cargoVolumeL"),
    trunkDepthCm: readNumber(record.trunkDepthCm, "trunkDepthCm"),
    trunkWidthCm: readNumber(record.trunkWidthCm, "trunkWidthCm"),
    trunkHeightCm: readNumber(record.trunkHeightCm, "trunkHeightCm"),
    seatsFoldFlat: readBoolean(record.seatsFoldFlat, "seatsFoldFlat"),
    description: readString(record.description, "description"),
    available: readBoolean(record.available, "available"),
    features: Array.isArray(record.features) ? record.features as string[] : [],
    createdAt: readString(record.createdAt, "createdAt"),
  };
}

/**
 * Listings APIs
 */
export async function fetchOwnerListings(): Promise<Car[]> {
  const payload = await requestJson<OwnerCarsEnvelope | unknown[]>("/api/cars", {
    method: "GET",
  });

  const cars = (payload as OwnerCarsEnvelope).cars ?? payload;

  if (!Array.isArray(cars)) throw new Error("Invalid listings");

  return cars.map(normalizeCar);
}

export async function fetchOwnerListingDetail(carId: string): Promise<Car> {
  const payload = await requestJson<unknown>(`/api/cars/${carId}`,  { method: "GET" });
  return normalizeCar(payload);
}

export async function createOwnerListing(payload: ListingPayload): Promise<Car> {
  const response = await requestJson<unknown>("/api/cars", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return normalizeCar(response);
}

export async function updateOwnerListing(
  carId: string,
  payload: Partial<ListingPayload>
): Promise<Car> {
  const response = await requestJson<unknown>(`/api/cars/${carId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return normalizeCar(response);
}

/**
 * DELETE (FIXED)
 */
export async function deleteOwnerListing(carId: string): Promise<void> {
  await requestJson<unknown>(`/api/cars/${carId}`, {
    method: "DELETE",
  });
}

/**
 * Estimate Cargo (FIXED)
 */
export async function estimateCargoFromVehicle(input: {
  make: string;
  model: string;
  year: number;
  seats: number;
}): Promise<EstimateResponse> {
  const res = await requestJson<Partial<EstimateResponse>>(
    "/api/cars/estimate-cargo",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );

  return {
    cargoVolumeL: res.cargoVolumeL ?? 0,
    trunkDepthCm: res.trunkDepthCm ?? 0,
    trunkWidthCm: res.trunkWidthCm ?? 0,
    trunkHeightCm: res.trunkHeightCm ?? 0,
    seatsFoldFlat: res.seatsFoldFlat ?? false,
    features: res.features ?? [],
    source: res.source,
    vehicleLabel: res.vehicleLabel,
    fallbackReason: res.fallbackReason,
  };
}

/**
 * Estimate Features
 */
export async function estimateFeaturesFromVehicle(input: {
  make: string;
  model: string;
  year: number;
  seats: number;
}): Promise<EstimateResponse> {
  const res = await requestJson<Partial<EstimateResponse>>(
    "/api/cars/estimate-features",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );

  return {
    cargoVolumeL: res.cargoVolumeL ?? 0,
    trunkDepthCm: res.trunkDepthCm ?? 0,
    trunkWidthCm: res.trunkWidthCm ?? 0,
    trunkHeightCm: res.trunkHeightCm ?? 0,
    seatsFoldFlat: res.seatsFoldFlat ?? false,
    features: res.features ?? [],
    source: res.source,
    vehicleLabel: res.vehicleLabel,
    fallbackReason: res.fallbackReason,
  };
}