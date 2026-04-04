<<<<<<< HEAD
import axios from 'axios';

const API_BASE_URL = '/api';

export interface Listing {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  imageUrls: string[];
}

export const createListing = async (listingData: Partial<Listing>): Promise<Listing> => {
  const response = await axios.post(`${API_BASE_URL}/listings`, listingData);
  return response.data;
};

export const getListing = async (id: string): Promise<Listing> => {
  const response = await axios.get(`${API_BASE_URL}/listings/${id}`);
  return response.data;
};

export const updateListing = async (id: string, listingData: Partial<Listing>): Promise<Listing> => {
  const response = await axios.put(`${API_BASE_URL}/listings/${id}`, listingData);
  return response.data;
};

export const deleteListing = async (id: string): Promise<void> => {
  await axios.delete(`${API_BASE_URL}/listings/${id}`);
};
=======
import type { Car } from "../types";
import { readAuthToken } from "./authStorage";

const DEFAULT_API_BASE_URL = "http://localhost:4000";

type ApiErrorEnvelope = {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
};

type OwnerCarsEnvelope = {
  cars?: unknown;
};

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
  if (typeof value === "string" && value.trim()) {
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
    return JSON.parse(text) as unknown;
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

function normalizeCar(value: unknown): Car {
  const record = asRecord(value);
  if (!record) {
    throw new Error("Invalid listing payload: expected object");
  }

  const owner = asRecord(record.owner);
  const ownerName =
    readOptionalString(record.ownerName) ??
    readOptionalString(record.ownerNameSnapshot) ??
    readOptionalString(owner?.name);
  const createdAt = readOptionalString(record.createdAt);
  const imageUrl = readOptionalString(record.imageUrl);

  if (!ownerName || !createdAt || !imageUrl) {
    throw new Error("Invalid listing payload: missing required car fields");
  }

  return {
    id: readString(record.id, "car.id"),
    ownerId: readString(record.ownerId, "car.ownerId"),
    ownerName,
    make: readString(record.make, "car.make"),
    model: readString(record.model, "car.model"),
    year: readNumber(record.year, "car.year"),
    imageUrl,
    imageUrls: Array.isArray(record.imageUrls)
      ? record.imageUrls.filter((item): item is string => typeof item === "string")
      : undefined,
    pricePerDay: readNumber(record.pricePerDay, "car.pricePerDay"),
    location: readString(record.location, "car.location"),
    city: readString(record.city, "car.city"),
    transmission: readString(record.transmission, "car.transmission") as Car["transmission"],
    fuelType: readString(record.fuelType, "car.fuelType") as Car["fuelType"],
    seats: readNumber(record.seats, "car.seats"),
    driverOption: readOptionalString(record.driverOption) as Car["driverOption"],
    cargoVolumeL: readNumber(record.cargoVolumeL, "car.cargoVolumeL"),
    trunkDepthCm: readNumber(record.trunkDepthCm, "car.trunkDepthCm"),
    trunkWidthCm: readNumber(record.trunkWidthCm, "car.trunkWidthCm"),
    trunkHeightCm: readNumber(record.trunkHeightCm, "car.trunkHeightCm"),
    seatsFoldFlat: readBoolean(record.seatsFoldFlat, "car.seatsFoldFlat"),
    description: readString(record.description, "car.description"),
    available: readBoolean(record.available, "car.available"),
    features: Array.isArray(record.features)
      ? record.features.filter((item): item is string => typeof item === "string")
      : [],
    createdAt,
  };
}

function buildHeaders(token?: string): HeadersInit {
  const resolvedToken = token ?? readAuthToken();
  return {
    "Content-Type": "application/json",
    ...(resolvedToken ? { Authorization: `Bearer ${resolvedToken}` } : {}),
  };
}

async function requestJson<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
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

function buildListingRequestBody(payload: Partial<ListingPayload>): Record<string, unknown> {
  const body: Record<string, unknown> = {};

  if (payload.make !== undefined) body.make = payload.make.trim();
  if (payload.model !== undefined) body.model = payload.model.trim();
  if (payload.year !== undefined) body.year = payload.year;
  if (payload.imageUrl !== undefined) body.imageUrl = payload.imageUrl.trim();
  if (payload.imageUrls !== undefined) {
    body.imageUrls = payload.imageUrls.map((image) => image.trim()).filter(Boolean);
  }
  if (payload.pricePerDay !== undefined) body.pricePerDay = payload.pricePerDay.trim();
  if (payload.location !== undefined) body.location = payload.location.trim();
  if (payload.city !== undefined) body.city = payload.city.trim();
  if (payload.transmission !== undefined) body.transmission = payload.transmission;
  if (payload.fuelType !== undefined) body.fuelType = payload.fuelType;
  if (payload.seats !== undefined) body.seats = payload.seats;
  if (payload.driverOption !== undefined) body.driverOption = payload.driverOption;
  if (payload.cargoVolumeL !== undefined) body.cargoVolumeL = payload.cargoVolumeL;
  if (payload.trunkDepthCm !== undefined) body.trunkDepthCm = payload.trunkDepthCm;
  if (payload.trunkWidthCm !== undefined) body.trunkWidthCm = payload.trunkWidthCm;
  if (payload.trunkHeightCm !== undefined) body.trunkHeightCm = payload.trunkHeightCm;
  if (payload.seatsFoldFlat !== undefined) body.seatsFoldFlat = payload.seatsFoldFlat;
  if (payload.description !== undefined) body.description = payload.description.trim();
  if (payload.features !== undefined) body.features = payload.features;
  if (payload.available !== undefined) body.available = payload.available;

  return body;
}

export async function fetchOwnerListings(): Promise<Car[]> {
  const payload = await requestJson<OwnerCarsEnvelope>("/api/cars", {
    method: "GET",
  });

  const record = asRecord(payload) as OwnerCarsEnvelope | null;
  const cars = record?.cars ?? payload;

  if (!Array.isArray(cars)) {
    throw new Error("Invalid owner listings payload: expected array");
  }

  return cars.map(normalizeCar);
}

export async function fetchOwnerListingDetail(carId: string): Promise<Car> {
  const payload = await requestJson<unknown>(`/api/cars/${carId}`, {
    method: "GET",
  });

  return normalizeCar(payload);
}

export async function createOwnerListing(payload: ListingPayload): Promise<Car> {
  const body = buildListingRequestBody(payload);
  const response = await requestJson<unknown>("/api/cars", {
    method: "POST",
    body: JSON.stringify(body),
  });

  return normalizeCar(response);
}

export async function updateOwnerListing(carId: string, payload: Partial<ListingPayload>): Promise<Car> {
  const body = buildListingRequestBody(payload);
  const response = await requestJson<unknown>(`/api/cars/${carId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });

  return normalizeCar(response);
}

export async function deleteOwnerListing(carId: string): Promise<void> {
  await requestJson<unknown>(`/api/cars/${carId}`, {
    method: "DELETE",
  });
}

export type CargoEstimate = {
  cargoVolumeL: number;
  trunkDepthCm: number;
  trunkWidthCm: number;
  trunkHeightCm: number;
  seatsFoldFlat: boolean;
  source: 'ai' | 'fallback';
  fallbackReason?: string;
  vehicleLabel: string;
};

export type FeaturesEstimate = {
  features: string[];
  source: 'ai' | 'fallback';
  fallbackReason?: string;
  vehicleLabel: string;
};

type VehicleEstimateInput = {
  make: string;
  model: string;
  year: number;
  seats: number;
};

export async function estimateCargoFromVehicle(input: VehicleEstimateInput): Promise<CargoEstimate> {
  return requestJson<CargoEstimate>("/api/cars/estimate-cargo", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function estimateFeaturesFromVehicle(input: VehicleEstimateInput): Promise<FeaturesEstimate> {
  return requestJson<FeaturesEstimate>("/api/cars/estimate-features", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
>>>>>>> origin/main
