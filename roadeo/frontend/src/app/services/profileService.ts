import type { User } from "../types";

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
  };
};

export type OwnerStatus = {
  ownerEnabled: boolean;
  listingCount: number;
};

export type UpdateProfilePayload = Pick<UnifiedProfile, "name" | "email" | "phone" | "location">;


export async function fetchMe(_userId: string): Promise<UnifiedProfile> {
  const token = localStorage.getItem("roadeo_auth_token");

  const response = await fetch("/api/me", {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  const json = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(json?.error?.message || "Failed to fetch profile");
  }

  return json.data as UnifiedProfile;
}

export async function patchMe(
  _userId: string,
  payload: UpdateProfilePayload
): Promise<UnifiedProfile> {
  const token = localStorage.getItem("roadeo_auth_token");

  const response = await fetch("/api/me", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone?.trim() || undefined,
      location: payload.location.trim(),
    }),
  });

  const json = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(json?.error?.message || "Failed to update profile");
  }

  return json.data as UnifiedProfile;
}

export async function fetchMePreferences(_userId: string): Promise<UnifiedPreferences> {
  const token = localStorage.getItem("roadeo_auth_token");

  const response = await fetch("/api/me/preferences", {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  const json = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(json?.error?.message || "Failed to fetch preferences");
  }

  return json.data as UnifiedPreferences;
}

export async function patchMePreferences(
  _userId: string,
  updates: Partial<UnifiedPreferences>,
): Promise<UnifiedPreferences> {
  const token = localStorage.getItem("roadeo_auth_token");

  const response = await fetch("/api/me/preferences", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(updates),
  });

  const json = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(json?.error?.message || "Failed to update preferences");
  }

  return json.data as UnifiedPreferences;
}


export async function fetchOwnerStatus(_userId: string): Promise<OwnerStatus> {
  const token = localStorage.getItem("roadeo_auth_token");

  const response = await fetch("/api/owner/status", {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  const json = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(json?.error?.message || "Failed to fetch owner status");
  }

  return json.data as OwnerStatus;
}
