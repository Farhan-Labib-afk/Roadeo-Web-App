import type { User } from "../types";
import { readAuthToken } from "./authStorage";

export type UnifiedProfileMode = "rentee" | "owner";
export type RenteeDriverPreference = "with" | "without";
export type RenteeTravelZonePreference = "city" | "province" | "cross-province";
export type RenteeDistanceBand = "under_100" | "100_250" | "250_plus";
export type OwnerTravelZoneDefault = "city" | "province" | "canada";

export type UnifiedPreferences = {
  activeMode: UnifiedProfileMode;
  notificationsEnabled: boolean;
  rentee: {
    defaultDriverMode: RenteeDriverPreference;
    preferredTravelZone: RenteeTravelZonePreference;
    typicalDailyDistanceBand: RenteeDistanceBand;
  };
  owner: {
    ownerEnabled: boolean;
    defaultTravelZoneAllowed: OwnerTravelZoneDefault;
    defaultDailyKmIncluded: number;
    extraKmFeeDefault: string;
    withDriverOffering: boolean;
    defaultDriverRate: string;
  };
};

export type UnifiedProfile = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: User["role"];
  createdAt: string;
  location: string;
  verification: {
    emailVerified: boolean;
    phoneVerified: boolean;
    idVerified: boolean;
    studentVerified: boolean; // [STUDENT FEATURE] UofC student verification status and email
    studentEmail: string | null;
  };
};

export type OwnerStatus = {
  ownerEnabled: boolean;
  listingCount: number;
};

export type UpdateProfilePayload = Pick<UnifiedProfile, "name" | "email" | "phone" | "location">;

const DEFAULT_API_BASE_URL = "http://localhost:4000";

type ApiErrorEnvelope = {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
};

type CurrentUserPayload = {
  id?: unknown;
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  role?: unknown;
  createdAt?: unknown;
  location?: unknown;
  studentVerified?: unknown; // [STUDENT FEATURE] Nested under verification in API response
  studentEmail?: unknown;
  verification?: {
    emailVerified?: unknown;
    phoneVerified?: unknown;
    idVerified?: unknown;
    studentVerified?: unknown;
    studentEmail?: unknown;
  } | null;
  profile?: {
    location?: unknown;
    emailVerified?: unknown;
    phoneVerified?: unknown;
    idVerified?: unknown;
    studentVerified?: unknown;
    studentEmail?: unknown;
  } | null;
};

type PreferencesPayload = {
  activeMode?: unknown;
  notificationsEnabled?: unknown;
  rentee?: {
    defaultDriverMode?: unknown;
    preferredTravelZone?: unknown;
    typicalDailyDistanceBand?: unknown;
  } | null;
  owner?: {
    ownerEnabled?: unknown;
    defaultTravelZoneAllowed?: unknown;
    defaultDailyKmIncluded?: unknown;
    extraKmFeeDefault?: unknown;
    withDriverOffering?: unknown;
    defaultDriverRate?: unknown;
  } | null;
  renteeDefaultDriverMode?: unknown;
  renteePreferredTravelZone?: unknown;
  renteeTypicalDailyDistanceBand?: unknown;
  ownerEnabled?: unknown;
  ownerDefaultTravelZoneAllowed?: unknown;
  ownerDefaultDailyKmIncluded?: unknown;
  ownerExtraKmFeeDefault?: unknown;
  ownerWithDriverOffering?: unknown;
  ownerDefaultDriverRate?: unknown;
};

type OwnerStatusPayload = {
  ownerEnabled?: unknown;
  listingCount?: unknown;
};

export class ProfileServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.name = "ProfileServiceError";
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

function readString(value: unknown, field: string): string {
  if (typeof value === "string") return value;
  throw new Error(`Invalid profile payload: expected string for ${field}`);
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function readBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function readNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  return fallback;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseResponse(text: string): unknown {
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function normalizeApiError(status: number, payload: unknown): ProfileServiceError {
  const record = asRecord(payload) as ApiErrorEnvelope | null;
  const code = record?.error?.code ?? "REQUEST_FAILED";
  const message = record?.error?.message ?? `Request failed with status ${status}`;
  return new ProfileServiceError(message, status, code, record?.error?.details);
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

function normalizeUnifiedProfile(value: unknown): UnifiedProfile {
  const record = asRecord(value) as CurrentUserPayload | null;
  if (!record) {
    throw new Error("Invalid profile payload: expected object");
  }

  return {
    id: readString(record.id, "profile.id"),
    name: readString(record.name, "profile.name"),
    email: readString(record.email, "profile.email"),
    phone: readOptionalString(record.phone),
    role: readString(record.role, "profile.role") as User["role"],
    createdAt: readOptionalString(record.createdAt) ?? new Date(0).toISOString(),
    location: readOptionalString(record.location) ?? readOptionalString(record.profile?.location) ?? "Calgary, AB",
    verification: {
      emailVerified: readBoolean(record.verification?.emailVerified, readBoolean(record.profile?.emailVerified, true)),
      phoneVerified: readBoolean(record.verification?.phoneVerified, readBoolean(record.profile?.phoneVerified)),
      idVerified: readBoolean(record.verification?.idVerified, readBoolean(record.profile?.idVerified)),
      studentVerified: readBoolean(record.verification?.studentVerified, readBoolean(record.studentVerified, readBoolean(record.profile?.studentVerified, false))), // [STUDENT FEATURE] Read from verification object, falling back to top-level and profile fields
      studentEmail: readOptionalString(record.verification?.studentEmail as string) ?? readOptionalString(record.studentEmail) ?? readOptionalString(record.profile?.studentEmail) ?? null,
    },
  };
}

function normalizePreferences(value: unknown): UnifiedPreferences {
  const record = asRecord(value) as PreferencesPayload | null;
  if (!record) {
    throw new Error("Invalid preferences payload: expected object");
  }

  return {
    activeMode: readString(record.activeMode, "preferences.activeMode") as UnifiedProfileMode,
    notificationsEnabled: readBoolean(record.notificationsEnabled, true),
    rentee: {
      defaultDriverMode: readString(
        record.rentee?.defaultDriverMode ?? record.renteeDefaultDriverMode,
        "preferences.renteeDefaultDriverMode",
      ) as RenteeDriverPreference,
      preferredTravelZone: readString(
        record.rentee?.preferredTravelZone ?? record.renteePreferredTravelZone,
        "preferences.renteePreferredTravelZone",
      ) as RenteeTravelZonePreference,
      typicalDailyDistanceBand: readString(
        record.rentee?.typicalDailyDistanceBand ?? record.renteeTypicalDailyDistanceBand,
        "preferences.renteeTypicalDailyDistanceBand",
      ) as RenteeDistanceBand,
    },
    owner: {
      ownerEnabled: readBoolean(record.owner?.ownerEnabled, readBoolean(record.ownerEnabled)),
      defaultTravelZoneAllowed: readString(
        record.owner?.defaultTravelZoneAllowed ?? record.ownerDefaultTravelZoneAllowed,
        "preferences.ownerDefaultTravelZoneAllowed",
      ) as OwnerTravelZoneDefault,
      defaultDailyKmIncluded: readNumber(record.owner?.defaultDailyKmIncluded ?? record.ownerDefaultDailyKmIncluded, 200),
      extraKmFeeDefault: readOptionalString(record.owner?.extraKmFeeDefault ?? record.ownerExtraKmFeeDefault) ?? "",
      withDriverOffering: readBoolean(record.owner?.withDriverOffering, readBoolean(record.ownerWithDriverOffering)),
      defaultDriverRate: readOptionalString(record.owner?.defaultDriverRate ?? record.ownerDefaultDriverRate) ?? "",
    },
  };
}

function normalizeOwnerStatus(value: unknown): OwnerStatus {
  const record = asRecord(value) as OwnerStatusPayload | null;
  if (!record) {
    throw new Error("Invalid owner status payload: expected object");
  }

  return {
    ownerEnabled: readBoolean(record.ownerEnabled),
    listingCount: readNumber(record.listingCount),
  };
}

function buildPreferencesPatchPayload(updates: Partial<UnifiedPreferences>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  if (updates.activeMode !== undefined) payload.activeMode = updates.activeMode;
  if (updates.notificationsEnabled !== undefined) payload.notificationsEnabled = updates.notificationsEnabled;
  const rentee: Record<string, unknown> = {};
  if (updates.rentee?.defaultDriverMode !== undefined) {
    rentee.defaultDriverMode = updates.rentee.defaultDriverMode;
  }
  if (updates.rentee?.preferredTravelZone !== undefined) {
    rentee.preferredTravelZone = updates.rentee.preferredTravelZone;
  }
  if (updates.rentee?.typicalDailyDistanceBand !== undefined) {
    rentee.typicalDailyDistanceBand = updates.rentee.typicalDailyDistanceBand;
  }
  if (Object.keys(rentee).length > 0) payload.rentee = rentee;

  const owner: Record<string, unknown> = {};
  if (updates.owner?.ownerEnabled !== undefined) owner.ownerEnabled = updates.owner.ownerEnabled;
  if (updates.owner?.defaultTravelZoneAllowed !== undefined) {
    owner.defaultTravelZoneAllowed = updates.owner.defaultTravelZoneAllowed;
  }
  if (updates.owner?.defaultDailyKmIncluded !== undefined) {
    owner.defaultDailyKmIncluded = updates.owner.defaultDailyKmIncluded;
  }
  if (updates.owner?.extraKmFeeDefault !== undefined) {
    owner.extraKmFeeDefault = updates.owner.extraKmFeeDefault;
  }
  if (updates.owner?.withDriverOffering !== undefined) {
    owner.withDriverOffering = updates.owner.withDriverOffering;
  }
  if (updates.owner?.defaultDriverRate !== undefined) {
    owner.defaultDriverRate = updates.owner.defaultDriverRate;
  }
  if (Object.keys(owner).length > 0) payload.owner = owner;

  return payload;
}

export async function fetchMe(userId: string): Promise<UnifiedProfile> {
  void userId;
  const payload = await requestJson<unknown>("/api/me", {
    method: "GET",
  });

  return normalizeUnifiedProfile(payload);
}

export async function patchMe(userId: string, payload: UpdateProfilePayload): Promise<UnifiedProfile> {
  void userId;
  const response = await requestJson<unknown>("/api/me", {
    method: "PATCH",
    body: JSON.stringify({
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone?.trim() || undefined,
      location: payload.location.trim(),
    }),
  });

  return normalizeUnifiedProfile(response);
}

export async function fetchMePreferences(userId: string): Promise<UnifiedPreferences> {
  void userId;
  const payload = await requestJson<unknown>("/api/me/preferences", {
    method: "GET",
  });

  return normalizePreferences(payload);
}

export async function patchMePreferences(
  _userId: string,
  updates: Partial<UnifiedPreferences>,
): Promise<UnifiedPreferences> {
  void _userId;
  const response = await requestJson<unknown>("/api/me/preferences", {
    method: "PATCH",
    body: JSON.stringify(buildPreferencesPatchPayload(updates)),
  });

  return normalizePreferences(response);
}

export async function patchMePassword(currentPassword: string, newPassword: string): Promise<void> {
  await requestJson<unknown>("/api/me/password", {
    method: "PATCH",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function fetchOwnerStatus(userId: string): Promise<OwnerStatus> {
  void userId;
  const payload = await requestJson<unknown>("/api/me/owner-status", {
    method: "GET",
  });

  return normalizeOwnerStatus(payload);
}

export type PublicProfile = {
  id: string;
  name: string;
  location: string;
  createdAt: string;
  verification: {
    idVerified: boolean;
  };
};

export async function fetchPublicProfile(userId: string): Promise<PublicProfile> {
  const payload = await requestJson<PublicProfile>(`/api/users/${userId}/public`, {
    method: "GET",
  });

  return payload;
}
