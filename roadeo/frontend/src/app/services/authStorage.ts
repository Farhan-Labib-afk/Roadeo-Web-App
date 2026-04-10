import type { User } from "../types";

export const AUTH_TOKEN_STORAGE_KEY = "roadeo_auth_token";
export const LEGACY_AUTH_TOKEN_STORAGE_KEY = "roadeo_token";
export const AUTH_USER_STORAGE_KEY = "roadeo_auth_user";
export const AUTH_TOKEN_STORAGE_KEYS = [
  AUTH_TOKEN_STORAGE_KEY,
  LEGACY_AUTH_TOKEN_STORAGE_KEY,
] as const;

export function readAuthToken(): string | null {
  for (const key of AUTH_TOKEN_STORAGE_KEYS) {
    const fromLocal = localStorage.getItem(key);
    if (fromLocal) return fromLocal;

    const fromSession = sessionStorage.getItem(key);
    if (fromSession) return fromSession;
  }

  return null;
}

export function writeAuthToken(token: string): void {
  localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
  localStorage.removeItem(LEGACY_AUTH_TOKEN_STORAGE_KEY);
  sessionStorage.removeItem(LEGACY_AUTH_TOKEN_STORAGE_KEY);
  sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}

export function clearAuthToken(): void {
  for (const key of AUTH_TOKEN_STORAGE_KEYS) {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  }
}

export function readCachedAuthUser(): User | null {
  const raw = localStorage.getItem(AUTH_USER_STORAGE_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as User;
  } catch {
    localStorage.removeItem(AUTH_USER_STORAGE_KEY);
    return null;
  }
}

export function writeCachedAuthUser(user: User): void {
  localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(user));
}

export function clearCachedAuthUser(): void {
  localStorage.removeItem(AUTH_USER_STORAGE_KEY);
}
