import type { AccountStatus, AdminListingStatus, BookingStatus, Car, UserRole } from "../types";
import { readAuthToken } from "./authStorage";

const DEFAULT_API_BASE_URL =
  typeof window !== "undefined" ? window.location.origin : "http://localhost:4000";

type ApiErrorEnvelope = {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
};

export type AdminOverview = {
  metrics: {
    totalUsers: number;
    activeRenters: number;
    activeRentees: number;
    suspendedUsers: number;
    approvedListings: number;
    reviewListings: number;
    hiddenListings: number;
    featuredListings: number;
    pendingBookings: number;
    approvedBookings: number;
    completedBookings: number;
  };
  alerts: Array<{
    id: string;
    severity: "info" | "warning" | "critical";
    title: string;
    copy: string;
    count: number;
  }>;
  recentActivity: Array<{
    id: string;
    kind: "user" | "listing" | "booking";
    title: string;
    copy: string;
    createdAt: string;
  }>;
};

export type AdminUserRecord = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string;
  createdAt: string;
  accountStatus: AccountStatus;
  accountStatusReason: string;
  location: string;
  verification: {
    emailVerified: boolean;
    phoneVerified: boolean;
    idVerified: boolean;
    studentVerified: boolean;
  };
  ratingAvg: number;
  ratingCount: number;
  stats: {
    listingCount: number;
    liveListingCount: number;
    pendingRequests: number;
    completedTrips: number;
  };
};

export type AdminListingRecord = {
  car: Car;
  owner: {
    id: string;
    name: string;
    email: string;
    accountStatus: AccountStatus;
    location?: string;
    ratingAvg?: number;
    ratingCount?: number;
    memberSince: string;
  };
  moderation: {
    adminStatus: AdminListingStatus;
    adminStatusReason: string;
    featuredByAdmin: boolean;
  };
  stats: {
    pendingRequests: number;
    upcomingApprovedTrips: number;
  };
};

export type AdminBookingRecord = {
  id: string;
  status: BookingStatus;
  startDate: string;
  endDate: string;
  totalPrice: number;
  message?: string;
  createdAt: string;
  updatedAt: string;
  car: {
    id: string;
    title: string;
    location: string;
    adminStatus: AdminListingStatus;
    featuredByAdmin: boolean;
  };
  owner: {
    id: string;
    name: string;
    accountStatus: AccountStatus;
  };
  rentee: {
    id: string;
    name: string;
    email: string;
  };
};

export class AdminServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.name = "AdminServiceError";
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

function readString(value: unknown, field: string): string {
  if (typeof value === "string") return value;
  throw new Error(`Invalid admin payload: expected string for ${field}`);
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

  throw new Error(`Invalid admin payload: expected number for ${field}`);
}

function readOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  return undefined;
}

function readBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function parseResponse(text: string): unknown {
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function normalizeApiError(status: number, payload: unknown): AdminServiceError {
  const record = asRecord(payload) as ApiErrorEnvelope | null;
  const code = record?.error?.code ?? "REQUEST_FAILED";
  const message = record?.error?.message ?? `Request failed with status ${status}`;
  return new AdminServiceError(message, status, code, record?.error?.details);
}

function buildHeaders(): HeadersInit {
  const token = readAuthToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(buildUrl(path), {
    ...init,
    headers: {
      ...buildHeaders(),
      ...(init.headers ?? {}),
    },
  });

  const payload = parseResponse(await response.text());
  if (!response.ok) {
    throw normalizeApiError(response.status, payload);
  }

  return payload as T;
}

function normalizeCar(value: unknown): Car {
  const record = asRecord(value);
  if (!record) {
    throw new Error("Invalid admin listing payload: expected car object");
  }

  return {
    id: readString(record.id, "car.id"),
    ownerId: readString(record.ownerId, "car.ownerId"),
    ownerName: readString(record.ownerName, "car.ownerName"),
    make: readString(record.make, "car.make"),
    model: readString(record.model, "car.model"),
    year: readNumber(record.year, "car.year"),
    imageUrl: readString(record.imageUrl, "car.imageUrl"),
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
    seatsFoldFlat: readBoolean(record.seatsFoldFlat),
    description: readString(record.description, "car.description"),
    available: readBoolean(record.available),
    adminStatus:
      record.adminStatus === "approved" ||
      record.adminStatus === "review" ||
      record.adminStatus === "hidden"
        ? record.adminStatus
        : undefined,
    adminStatusReason: readOptionalString(record.adminStatusReason),
    featuredByAdmin: typeof record.featuredByAdmin === "boolean" ? record.featuredByAdmin : undefined,
    features: Array.isArray(record.features)
      ? record.features.filter((item): item is string => typeof item === "string")
      : [],
    createdAt: readString(record.createdAt, "car.createdAt"),
  };
}

function normalizeOverview(value: unknown): AdminOverview {
  const record = asRecord(value);
  const metrics = asRecord(record?.metrics);

  if (!record || !metrics) {
    throw new Error("Invalid admin overview payload");
  }

  return {
    metrics: {
      totalUsers: readNumber(metrics.totalUsers, "overview.totalUsers"),
      activeRenters: readNumber(metrics.activeRenters, "overview.activeRenters"),
      activeRentees: readNumber(metrics.activeRentees, "overview.activeRentees"),
      suspendedUsers: readNumber(metrics.suspendedUsers, "overview.suspendedUsers"),
      approvedListings: readNumber(metrics.approvedListings, "overview.approvedListings"),
      reviewListings: readNumber(metrics.reviewListings, "overview.reviewListings"),
      hiddenListings: readNumber(metrics.hiddenListings, "overview.hiddenListings"),
      featuredListings: readNumber(metrics.featuredListings, "overview.featuredListings"),
      pendingBookings: readNumber(metrics.pendingBookings, "overview.pendingBookings"),
      approvedBookings: readNumber(metrics.approvedBookings, "overview.approvedBookings"),
      completedBookings: readNumber(metrics.completedBookings, "overview.completedBookings"),
    },
    alerts: Array.isArray(record.alerts)
      ? record.alerts.map((item) => {
          const entry = asRecord(item);
          return {
            id: readString(entry?.id, "alert.id"),
            severity:
              entry?.severity === "warning" || entry?.severity === "critical" ? entry.severity : "info",
            title: readString(entry?.title, "alert.title"),
            copy: readString(entry?.copy, "alert.copy"),
            count: readNumber(entry?.count, "alert.count"),
          };
        })
      : [],
    recentActivity: Array.isArray(record.recentActivity)
      ? record.recentActivity.map((item) => {
          const entry = asRecord(item);
          return {
            id: readString(entry?.id, "activity.id"),
            kind:
              entry?.kind === "listing" || entry?.kind === "booking" ? entry.kind : "user",
            title: readString(entry?.title, "activity.title"),
            copy: readString(entry?.copy, "activity.copy"),
            createdAt: readString(entry?.createdAt, "activity.createdAt"),
          };
        })
      : [],
  };
}

function normalizeAdminUsers(value: unknown): Array<AdminUserRecord> {
  const record = asRecord(value);
  const users = record?.users;

  if (!Array.isArray(users)) {
    throw new Error("Invalid admin users payload");
  }

  return users.map((item) => {
    const entry = asRecord(item);
    const verification = asRecord(entry?.verification);
    const stats = asRecord(entry?.stats);

    return {
      id: readString(entry?.id, "user.id"),
      email: readString(entry?.email, "user.email"),
      name: readString(entry?.name, "user.name"),
      role: readString(entry?.role, "user.role") as UserRole,
      phone: readOptionalString(entry?.phone),
      createdAt: readString(entry?.createdAt, "user.createdAt"),
      accountStatus: readString(entry?.accountStatus, "user.accountStatus") as AccountStatus,
      accountStatusReason: readOptionalString(entry?.accountStatusReason) ?? "",
      location: readString(entry?.location, "user.location"),
      verification: {
        emailVerified: readBoolean(verification?.emailVerified),
        phoneVerified: readBoolean(verification?.phoneVerified),
        idVerified: readBoolean(verification?.idVerified),
        studentVerified: readBoolean(verification?.studentVerified),
      },
      ratingAvg: readOptionalNumber(entry?.ratingAvg) ?? 0,
      ratingCount: readOptionalNumber(entry?.ratingCount) ?? 0,
      stats: {
        listingCount: readOptionalNumber(stats?.listingCount) ?? 0,
        liveListingCount: readOptionalNumber(stats?.liveListingCount) ?? 0,
        pendingRequests: readOptionalNumber(stats?.pendingRequests) ?? 0,
        completedTrips: readOptionalNumber(stats?.completedTrips) ?? 0,
      },
    };
  });
}

function normalizeAdminListings(value: unknown): Array<AdminListingRecord> {
  const record = asRecord(value);
  const listings = record?.listings;

  if (!Array.isArray(listings)) {
    throw new Error("Invalid admin listings payload");
  }

  return listings.map((item) => {
    const entry = asRecord(item);
    const owner = asRecord(entry?.owner);
    const moderation = asRecord(entry?.moderation);
    const stats = asRecord(entry?.stats);

    return {
      car: normalizeCar(entry?.car),
      owner: {
        id: readString(owner?.id, "listing.owner.id"),
        name: readString(owner?.name, "listing.owner.name"),
        email: readString(owner?.email, "listing.owner.email"),
        accountStatus: readString(owner?.accountStatus, "listing.owner.accountStatus") as AccountStatus,
        location: readOptionalString(owner?.location),
        ratingAvg: readOptionalNumber(owner?.ratingAvg),
        ratingCount: readOptionalNumber(owner?.ratingCount),
        memberSince: readString(owner?.memberSince, "listing.owner.memberSince"),
      },
      moderation: {
        adminStatus: readString(moderation?.adminStatus, "listing.moderation.adminStatus") as AdminListingStatus,
        adminStatusReason: readOptionalString(moderation?.adminStatusReason) ?? "",
        featuredByAdmin: readBoolean(moderation?.featuredByAdmin),
      },
      stats: {
        pendingRequests: readOptionalNumber(stats?.pendingRequests) ?? 0,
        upcomingApprovedTrips: readOptionalNumber(stats?.upcomingApprovedTrips) ?? 0,
      },
    };
  });
}

function normalizeAdminBookings(value: unknown): Array<AdminBookingRecord> {
  const record = asRecord(value);
  const bookings = record?.bookings;

  if (!Array.isArray(bookings)) {
    throw new Error("Invalid admin bookings payload");
  }

  return bookings.map((item) => {
    const entry = asRecord(item);
    const car = asRecord(entry?.car);
    const owner = asRecord(entry?.owner);
    const rentee = asRecord(entry?.rentee);

    return {
      id: readString(entry?.id, "booking.id"),
      status: readString(entry?.status, "booking.status") as BookingStatus,
      startDate: readString(entry?.startDate, "booking.startDate"),
      endDate: readString(entry?.endDate, "booking.endDate"),
      totalPrice: readNumber(entry?.totalPrice, "booking.totalPrice"),
      message: readOptionalString(entry?.message),
      createdAt: readString(entry?.createdAt, "booking.createdAt"),
      updatedAt: readString(entry?.updatedAt, "booking.updatedAt"),
      car: {
        id: readString(car?.id, "booking.car.id"),
        title: readString(car?.title, "booking.car.title"),
        location: readString(car?.location, "booking.car.location"),
        adminStatus: readString(car?.adminStatus, "booking.car.adminStatus") as AdminListingStatus,
        featuredByAdmin: readBoolean(car?.featuredByAdmin),
      },
      owner: {
        id: readString(owner?.id, "booking.owner.id"),
        name: readString(owner?.name, "booking.owner.name"),
        accountStatus: readString(owner?.accountStatus, "booking.owner.accountStatus") as AccountStatus,
      },
      rentee: {
        id: readString(rentee?.id, "booking.rentee.id"),
        name: readString(rentee?.name, "booking.rentee.name"),
        email: readString(rentee?.email, "booking.rentee.email"),
      },
    };
  });
}

function buildSearchParams(params: Record<string, string | number | boolean | undefined>): string {
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === "") return;
    searchParams.set(key, String(value));
  });

  const queryString = searchParams.toString();
  return queryString ? `?${queryString}` : "";
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  return normalizeOverview(await requestJson("/api/admin/overview", { method: "GET" }));
}

export async function fetchAdminUsers(filters: {
  search?: string;
  role?: UserRole | "all";
  accountStatus?: AccountStatus | "all";
  verification?: "all" | "trusted" | "needs_review";
  limit?: number;
} = {}): Promise<Array<AdminUserRecord>> {
  const query = buildSearchParams(filters);
  return normalizeAdminUsers(await requestJson(`/api/admin/users${query}`, { method: "GET" }));
}

export async function updateAdminUserAccount(
  userId: string,
  payload: { accountStatus: AccountStatus; reason?: string },
): Promise<void> {
  await requestJson(`/api/admin/users/${userId}/account`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminUserVerification(
  userId: string,
  payload: {
    emailVerified?: boolean;
    phoneVerified?: boolean;
    idVerified?: boolean;
    studentVerified?: boolean;
  },
): Promise<void> {
  await requestJson(`/api/admin/users/${userId}/verification`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminListings(filters: {
  search?: string;
  status?: AdminListingStatus | "all";
  featured?: "all" | boolean;
  limit?: number;
} = {}): Promise<Array<AdminListingRecord>> {
  const query = buildSearchParams(filters);
  return normalizeAdminListings(await requestJson(`/api/admin/listings${query}`, { method: "GET" }));
}

export async function updateAdminListingModeration(
  listingId: string,
  payload: {
    adminStatus?: AdminListingStatus;
    reason?: string;
    featuredByAdmin?: boolean;
  },
): Promise<void> {
  await requestJson(`/api/admin/listings/${listingId}/moderation`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminBookings(filters: {
  search?: string;
  status?: BookingStatus | "all";
  limit?: number;
} = {}): Promise<Array<AdminBookingRecord>> {
  const query = buildSearchParams(filters);
  return normalizeAdminBookings(await requestJson(`/api/admin/bookings${query}`, { method: "GET" }));
}
