import type { Car, User } from "../types";
import { getCars, STORAGE_KEYS } from "../utils/mockData";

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

const PROFILE_META_KEY = "roadeo_profile_meta";
const PROFILE_PREFS_KEY = "roadeo_profile_preferences";

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function readUsers(): User[] {
  const raw = localStorage.getItem(STORAGE_KEYS.users);
  return raw ? (JSON.parse(raw) as User[]) : [];
}

function writeUsers(users: User[]): void {
  localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users));
}

function readProfileMeta(): Record<string, Pick<UnifiedProfile, "location" | "verification">> {
  const raw = localStorage.getItem(PROFILE_META_KEY);
  return raw
    ? (JSON.parse(raw) as Record<string, Pick<UnifiedProfile, "location" | "verification">>)
    : {};
}

function writeProfileMeta(meta: Record<string, Pick<UnifiedProfile, "location" | "verification">>): void {
  localStorage.setItem(PROFILE_META_KEY, JSON.stringify(meta));
}

function readProfilePreferences(): Record<string, UnifiedPreferences> {
  const raw = localStorage.getItem(PROFILE_PREFS_KEY);
  return raw ? (JSON.parse(raw) as Record<string, UnifiedPreferences>) : {};
}

function writeProfilePreferences(preferences: Record<string, UnifiedPreferences>): void {
  localStorage.setItem(PROFILE_PREFS_KEY, JSON.stringify(preferences));
}

function inferLocation(user?: User): string {
  if (!user) return "Calgary, AB";
  if (user.role === "renter") return "Calgary, AB";
  return "Alberta, Canada";
}

function defaultProfileMeta(user?: User): Pick<UnifiedProfile, "location" | "verification"> {
  return {
    location: inferLocation(user),
    verification: {
      emailVerified: true,
      phoneVerified: Boolean(user?.phone),
      idVerified: false,
    },
  };
}

function defaultPreferences(): UnifiedPreferences {
  return {
    activeMode: "rentee",
    notificationsEnabled: true,
    rentee: {
      defaultDriverMode: "without",
      preferredTravelZone: "province",
      typicalDailyDistanceBand: "100_250",
    },
    owner: {
      ownerEnabled: false,
      defaultTravelZoneAllowed: "province",
      defaultDailyKmIncluded: 200,
      extraKmFeeDefault: "",
      withDriverOffering: false,
      defaultDriverRate: "",
    },
  };
}

function toUnifiedProfile(user: User, meta: Pick<UnifiedProfile, "location" | "verification">): UnifiedProfile {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt,
    location: meta.location,
    verification: meta.verification,
  };
}

function getCarsByOwner(ownerId: string): Car[] {
  return getCars().filter((car) => car.ownerId === ownerId);
}


export async function fetchMe(userId: string): Promise<UnifiedProfile> {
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
  userId: string,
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

export async function fetchMePreferences(userId: string): Promise<UnifiedPreferences> {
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
  userId: string,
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

/*
  DB handoff note:
  Replace this with GET /api/owner/status
*/
export async function fetchOwnerStatus(userId: string): Promise<OwnerStatus> {
  await wait(120);

  const listingCount = getCarsByOwner(userId).length;
  const prefs = await fetchMePreferences(userId);

  return {
    ownerEnabled: prefs.owner.ownerEnabled || listingCount > 0,
    listingCount,
  };
}
