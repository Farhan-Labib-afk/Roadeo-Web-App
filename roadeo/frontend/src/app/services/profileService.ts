import type { Car, User } from "../types";
import { getCars, initializeMockData, STORAGE_KEYS } from "../utils/mockData";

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
  initializeMockData();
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
  initializeMockData();
  return getCars().filter((car) => car.ownerId === ownerId);
}

/*
  DB handoff note:
  Replace this with GET /api/me
*/
export async function fetchMe(userId: string): Promise<UnifiedProfile> {
  await wait(160);

  const users = readUsers();
  const user = users.find((item) => item.id === userId);
  if (!user) throw new Error("User profile not found");

  const profileMetaMap = readProfileMeta();
  const existingMeta = profileMetaMap[user.id] ?? defaultProfileMeta(user);

  if (!profileMetaMap[user.id]) {
    profileMetaMap[user.id] = existingMeta;
    writeProfileMeta(profileMetaMap);
  }

  return toUnifiedProfile(user, existingMeta);
}

/*
  DB handoff note:
  Replace this with PATCH /api/me
*/
export async function patchMe(userId: string, payload: UpdateProfilePayload): Promise<UnifiedProfile> {
  await wait(180);

  const users = readUsers();
  const userIndex = users.findIndex((item) => item.id === userId);
  if (userIndex < 0) throw new Error("User profile not found");

  const existing = users[userIndex];
  const nextUser: User = {
    ...existing,
    name: payload.name.trim(),
    email: payload.email.trim().toLowerCase(),
    phone: payload.phone?.trim() || undefined,
  };

  users[userIndex] = nextUser;
  writeUsers(users);

  const activeRaw = localStorage.getItem(STORAGE_KEYS.user);
  if (activeRaw) {
    const activeUser = JSON.parse(activeRaw) as User;
    if (activeUser.id === userId) {
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(nextUser));
    }
  }

  const profileMetaMap = readProfileMeta();
  const existingMeta = profileMetaMap[userId] ?? defaultProfileMeta(nextUser);
  const nextMeta = {
    ...existingMeta,
    location: payload.location.trim() || existingMeta.location,
    verification: {
      ...existingMeta.verification,
      phoneVerified: Boolean(nextUser.phone),
      emailVerified: true,
    },
  };

  profileMetaMap[userId] = nextMeta;
  writeProfileMeta(profileMetaMap);

  return toUnifiedProfile(nextUser, nextMeta);
}

/*
  DB handoff note:
  Replace this with GET /api/me/preferences
*/
export async function fetchMePreferences(userId: string): Promise<UnifiedPreferences> {
  await wait(130);

  const map = readProfilePreferences();
  const existing = map[userId];
  if (existing) return existing;

  const defaults = defaultPreferences();
  map[userId] = defaults;
  writeProfilePreferences(map);
  return defaults;
}

/*
  DB handoff note:
  Replace this with PATCH /api/me/preferences
*/
export async function patchMePreferences(
  userId: string,
  updates: Partial<UnifiedPreferences>,
): Promise<UnifiedPreferences> {
  await wait(170);

  const map = readProfilePreferences();
  const current = map[userId] ?? defaultPreferences();

  const next: UnifiedPreferences = {
    ...current,
    ...updates,
    rentee: {
      ...current.rentee,
      ...(updates.rentee ?? {}),
    },
    owner: {
      ...current.owner,
      ...(updates.owner ?? {}),
    },
  };

  map[userId] = next;
  writeProfilePreferences(map);

  return next;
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
