import type { Booking, BookingStatus, Car } from "../types";

const DEFAULT_API_BASE_URL = "http://localhost:4000";
const AUTH_TOKEN_STORAGE_KEYS = ["roadeo_auth_token", "roadeo_token"] as const;
const LEGACY_BOOKINGS_STORAGE_KEY = "roadeo_bookings";

export type BookingRoleFilter = "as_owner" | "as_rentee";

export type BookingListFilters = {
  role?: BookingRoleFilter;
  status?: BookingStatus;
  carId?: string;
  upcomingOnly?: boolean;
  page?: number;
  limit?: number;
};

export type BookingReadFilters = Omit<BookingListFilters, "role">;

export type BookingRequestOptions = {
  token?: string;
  signal?: AbortSignal;
};

export type CreateBookingPayload = {
  carId: string;
  startDate: string;
  endDate: string;
  message?: string;
};

export type UpdateBookingStatusPayload = {
  status: Exclude<BookingStatus, "pending">;
  message?: string;
};

export type BookedDateRange = {
  startDate: string;
  endDate: string;
};

export type BookingListQuery = Record<string, string | number | boolean | undefined>;

export type CreateBookingRequestBody = {
  carId: string;
  startDate: string;
  endDate: string;
  message?: string;
};

export type UpdateBookingStatusRequestBody = {
  status: Exclude<BookingStatus, "pending">;
  message?: string;
};

export type BookingServiceRequestOptions = BookingRequestOptions & {
  method?: "GET" | "POST" | "PATCH";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
};

type ApiErrorEnvelope = {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
};

type BookingsEnvelope = {
  bookings?: unknown;
};

type BookingEnvelope = {
  booking?: unknown;
};

type BookedDatesEnvelope = {
  bookedDates?: unknown;
};

export class BookingServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "BookingServiceError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL as string | undefined;
  return (envUrl && envUrl.trim() ? envUrl : DEFAULT_API_BASE_URL).replace(/\/$/, "");
}

function readAuthToken(): string | null {
  for (const key of AUTH_TOKEN_STORAGE_KEYS) {
    const fromLocal = localStorage.getItem(key);
    if (fromLocal) return fromLocal;

    const fromSession = sessionStorage.getItem(key);
    if (fromSession) return fromSession;
  }

  return null;
}

export function readLegacyStoredBookings(): Booking[] {
  const raw = localStorage.getItem(LEGACY_BOOKINGS_STORAGE_KEY);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    return normalizeBookings(parsed);
  } catch {
    return [];
  }
}

export function readLegacyStoredOwnerBookings(ownerId?: string): Booking[] {
  if (!ownerId) return [];
  return readLegacyStoredBookings().filter((booking) => booking.ownerId === ownerId);
}

export function readLegacyStoredRenteeBookings(renteeId?: string): Booking[] {
  if (!renteeId) return [];
  return readLegacyStoredBookings().filter((booking) => booking.renteeId === renteeId);
}

export function mirrorLegacyStoredBooking(updatedBooking: Booking): void {
  const bookings = readLegacyStoredBookings();
  const nextBookings = [...bookings];
  const existingIndex = nextBookings.findIndex((booking) => booking.id === updatedBooking.id);

  if (existingIndex >= 0) {
    nextBookings[existingIndex] = updatedBooking;
  } else {
    nextBookings.push(updatedBooking);
  }

  localStorage.setItem(LEGACY_BOOKINGS_STORAGE_KEY, JSON.stringify(nextBookings));
}

function buildUrl(path: string, query?: Record<string, string | number | boolean | undefined>): string {
  const url = new URL(path, getApiBaseUrl());

  if (!query) return url.toString();

  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") {
      return;
    }

    url.searchParams.set(key, String(value));
  });

  return url.toString();
}

function buildHeaders(token?: string): HeadersInit {
  const resolvedToken = token ?? readAuthToken();
  return {
    "Content-Type": "application/json",
    ...(resolvedToken ? { Authorization: `Bearer ${resolvedToken}` } : {}),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readString(value: unknown, field: string): string {
  if (typeof value === "string") return value;
  throw new Error(`Invalid booking payload: expected string for ${field}`);
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function readNumber(value: unknown, field: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  throw new Error(`Invalid booking payload: expected number for ${field}`);
}

function readBoolean(value: unknown, field: string): boolean {
  if (typeof value === "boolean") return value;
  throw new Error(`Invalid booking payload: expected boolean for ${field}`);
}

export function normalizeBookingCar(value: unknown): Car | undefined {
  const record = asRecord(value);
  if (!record) return undefined;

  const ownerName =
    readOptionalString(record.ownerName) ??
    readOptionalString(record.ownerNameSnapshot);

  const createdAt = readOptionalString(record.createdAt);
  const imageUrl = readOptionalString(record.imageUrl);

  if (!ownerName || !createdAt || !imageUrl) {
    return undefined;
  }

  try {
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
  } catch {
    return undefined;
  }
}

export function normalizeBooking(value: unknown): Booking {
  const record = asRecord(value);
  if (!record) {
    throw new Error("Invalid booking payload: expected object");
  }

  const renteeName =
    readOptionalString(record.renteeName) ??
    readOptionalString(record.renteeNameSnapshot);

  const renteeEmail =
    readOptionalString(record.renteeEmail) ??
    readOptionalString(record.renteeEmailSnapshot);

  if (!renteeName || !renteeEmail) {
    throw new Error("Invalid booking payload: missing rentee snapshot fields");
  }

  return {
    id: readString(record.id, "booking.id"),
    carId: readString(record.carId, "booking.carId"),
    car: normalizeBookingCar(record.car),
    renteeId: readString(record.renteeId, "booking.renteeId"),
    renteeName,
    renteeEmail,
    ownerId: readString(record.ownerId, "booking.ownerId"),
    startDate: readString(record.startDate, "booking.startDate"),
    endDate: readString(record.endDate, "booking.endDate"),
    totalPrice: readNumber(record.totalPrice, "booking.totalPrice"),
    status: readString(record.status, "booking.status") as BookingStatus,
    message: readOptionalString(record.message),
    createdAt: readString(record.createdAt, "booking.createdAt"),
    updatedAt: readString(record.updatedAt, "booking.updatedAt"),
  };
}

export function normalizeBookings(value: unknown): Booking[] {
  if (!Array.isArray(value)) {
    throw new Error("Invalid bookings payload: expected array");
  }

  return value.map(normalizeBooking);
}

export function normalizeBookedDateRanges(value: unknown): BookedDateRange[] {
  if (!Array.isArray(value)) {
    throw new Error("Invalid booked dates payload: expected array");
  }

  return value.map((item) => {
    const record = asRecord(item);
    if (!record) {
      throw new Error("Invalid booked date payload: expected object");
    }

    return {
      startDate: readString(record.startDate, "bookedDates.startDate"),
      endDate: readString(record.endDate, "bookedDates.endDate"),
    };
  });
}

export function isUpcomingBooking(booking: Booking, now = new Date()): boolean {
  return booking.status === "approved" && new Date(booking.endDate).getTime() >= now.getTime();
}

export function buildBookingListQuery(filters: BookingListFilters = {}): BookingListQuery {
  return {
    role: filters.role,
    status: filters.status,
    carId: filters.carId,
    upcomingOnly: filters.upcomingOnly,
    page: filters.page,
    limit: filters.limit,
  };
}

function normalizeApiError(status: number, payload: unknown): BookingServiceError {
  const record = asRecord(payload) as ApiErrorEnvelope | null;
  const code = record?.error?.code ?? "REQUEST_FAILED";
  const message = record?.error?.message ?? `Request failed with status ${status}`;
  return new BookingServiceError(message, status, code, record?.error?.details);
}

function unwrapDataEnvelope(payload: unknown): unknown {
  const record = asRecord(payload);
  return record?.data !== undefined ? record.data : payload;
}

async function parseResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function requestJson<T>(path: string, options: BookingServiceRequestOptions = {}): Promise<T> {
  const response = await fetch(buildUrl(path, options.query), {
    method: options.method ?? "GET",
    headers: buildHeaders(options.token),
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });

  const payload = await parseResponse(response);
  if (!response.ok) {
    throw normalizeApiError(response.status, payload);
  }

  return payload as T;
}

function normalizeBookingsEnvelope(payload: unknown): Booking[] {
  const record = asRecord(payload) as BookingsEnvelope | null;
  if (record?.bookings !== undefined) {
    return normalizeBookings(record.bookings);
  }

  return normalizeBookings(payload);
}

function normalizeBookedDatesEnvelope(payload: unknown): BookedDateRange[] {
  const record = asRecord(payload) as BookedDatesEnvelope | null;
  if (record?.bookedDates !== undefined) {
    return normalizeBookedDateRanges(record.bookedDates);
  }

  return normalizeBookedDateRanges(payload);
}

export function normalizeBookingListResponse(payload: unknown): Booking[] {
  return normalizeBookingsEnvelope(unwrapDataEnvelope(payload));
}

export function normalizeBookingDetailResponse(payload: unknown): Booking {
  const unwrapped = unwrapDataEnvelope(payload);
  const record = asRecord(unwrapped) as BookingEnvelope | null;
  if (record?.booking !== undefined) {
    return normalizeBooking(record.booking);
  }

  return normalizeBooking(unwrapped);
}

export function normalizeBookedDatesResponse(payload: unknown): BookedDateRange[] {
  return normalizeBookedDatesEnvelope(unwrapDataEnvelope(payload));
}

export function buildCreateBookingRequestBody(
  input: CreateBookingPayload,
): CreateBookingRequestBody {
  const message = input.message?.trim();

  return {
    carId: input.carId.trim(),
    startDate: input.startDate.trim(),
    endDate: input.endDate.trim(),
    ...(message ? { message } : {}),
  };
}

export function normalizeCreateBookingResponse(payload: unknown): Booking {
  return normalizeBookingDetailResponse(payload);
}

export function buildUpdateBookingStatusRequestBody(
  input: UpdateBookingStatusPayload,
): UpdateBookingStatusRequestBody {
  const message = input.message?.trim();

  return {
    status: input.status,
    ...(message ? { message } : {}),
  };
}

export function normalizeUpdateBookingStatusResponse(payload: unknown): Booking {
  return normalizeBookingDetailResponse(payload);
}

export async function fetchBookings(
  filters: BookingListFilters = {},
  options: BookingRequestOptions = {},
): Promise<Booking[]> {
  const query = buildBookingListQuery(filters);
  const payload = await requestJson<unknown>("/api/bookings", {
    method: "GET",
    token: options.token,
    signal: options.signal,
    query,
  });

  const bookings = normalizeBookingListResponse(payload);
  return filters.upcomingOnly ? bookings.filter((booking) => isUpcomingBooking(booking)) : bookings;
}

export async function fetchOwnerBookings(
  filters: BookingReadFilters = {},
  options: BookingRequestOptions = {},
): Promise<Booking[]> {
  return fetchBookings({ ...filters, role: "as_owner" }, options);
}

export async function fetchRenteeBookings(
  filters: BookingReadFilters = {},
  options: BookingRequestOptions = {},
): Promise<Booking[]> {
  return fetchBookings({ ...filters, role: "as_rentee" }, options);
}

export async function fetchBooking(
  bookingId: string,
  options: BookingRequestOptions = {},
): Promise<Booking> {
  const payload = await requestJson<unknown>(`/api/bookings/${bookingId}`, {
    method: "GET",
    token: options.token,
    signal: options.signal,
  });

  return normalizeBookingDetailResponse(payload);
}

export async function createBookingRequest(
  input: CreateBookingPayload,
  options: BookingRequestOptions = {},
): Promise<Booking> {
  const body = buildCreateBookingRequestBody(input);
  const payload = await requestJson<unknown>("/api/bookings", {
    method: "POST",
    token: options.token,
    signal: options.signal,
    body,
  });

  return normalizeCreateBookingResponse(payload);
}

export async function updateBookingStatusRequest(
  bookingId: string,
  input: UpdateBookingStatusPayload,
  options: BookingRequestOptions = {},
): Promise<Booking> {
  const body = buildUpdateBookingStatusRequestBody(input);
  const payload = await requestJson<unknown>(`/api/bookings/${bookingId}/status`, {
    method: "PATCH",
    token: options.token,
    signal: options.signal,
    body,
  });

  return normalizeUpdateBookingStatusResponse(payload);
}

export async function approveBookingRequest(
  bookingId: string,
  options: BookingRequestOptions = {},
): Promise<Booking> {
  return updateBookingStatusRequest(bookingId, { status: "approved" }, options);
}

export async function rejectBookingRequest(
  bookingId: string,
  message?: string,
  options: BookingRequestOptions = {},
): Promise<Booking> {
  return updateBookingStatusRequest(bookingId, { status: "rejected", message }, options);
}

export async function cancelBookingRequest(
  bookingId: string,
  message?: string,
  options: BookingRequestOptions = {},
): Promise<Booking> {
  return updateBookingStatusRequest(bookingId, { status: "cancelled", message }, options);
}

export async function fetchBookedDates(
  carId: string,
  options: BookingRequestOptions = {},
): Promise<BookedDateRange[]> {
  const payload = await requestJson<unknown>("/api/bookings", {
    method: "GET",
    token: options.token,
    signal: options.signal,
    query: {
      carId,
    },
  });

  return normalizeBookedDatesResponse(payload);
}
