import { beforeEach, describe, expect, it } from "vitest";
import {
  AUTH_USER_STORAGE_KEY,
  AUTH_TOKEN_STORAGE_KEY,
  LEGACY_AUTH_TOKEN_STORAGE_KEY,
  clearAuthToken,
  clearCachedAuthUser,
  readAuthToken,
  readCachedAuthUser,
  writeCachedAuthUser,
  writeAuthToken,
} from "./authStorage";

describe("authStorage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("prefers the canonical token key over legacy storage", () => {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "canonical-token");
    localStorage.setItem(LEGACY_AUTH_TOKEN_STORAGE_KEY, "legacy-token");

    expect(readAuthToken()).toBe("canonical-token");
  });

  it("falls back to legacy token storage when the canonical key is absent", () => {
    sessionStorage.setItem(LEGACY_AUTH_TOKEN_STORAGE_KEY, "legacy-session-token");

    expect(readAuthToken()).toBe("legacy-session-token");
  });

  it("writes the canonical token and clears legacy auth storage", () => {
    localStorage.setItem(LEGACY_AUTH_TOKEN_STORAGE_KEY, "legacy-local-token");
    sessionStorage.setItem(LEGACY_AUTH_TOKEN_STORAGE_KEY, "legacy-session-token");
    sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "session-token");

    writeAuthToken("fresh-token");

    expect(localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBe("fresh-token");
    expect(localStorage.getItem(LEGACY_AUTH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(LEGACY_AUTH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("clears canonical and legacy auth tokens from both storage scopes", () => {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "local-token");
    localStorage.setItem(LEGACY_AUTH_TOKEN_STORAGE_KEY, "local-legacy-token");
    sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "session-token");
    sessionStorage.setItem(LEGACY_AUTH_TOKEN_STORAGE_KEY, "session-legacy-token");

    clearAuthToken();

    expect(localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(LEGACY_AUTH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(LEGACY_AUTH_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("round-trips the cached authenticated user", () => {
    writeCachedAuthUser({
      id: "user_cached",
      email: "cached@example.com",
      name: "Cached User",
      role: "rentee",
      createdAt: "2026-04-08T10:00:00Z",
    });

    expect(readCachedAuthUser()).toEqual({
      id: "user_cached",
      email: "cached@example.com",
      name: "Cached User",
      role: "rentee",
      createdAt: "2026-04-08T10:00:00Z",
    });
  });

  it("clears the cached authenticated user", () => {
    localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify({
      id: "user_cached",
      email: "cached@example.com",
      name: "Cached User",
      role: "renter",
      createdAt: "2026-04-08T10:00:00Z",
    }));

    clearCachedAuthUser();

    expect(readCachedAuthUser()).toBeNull();
    expect(localStorage.getItem(AUTH_USER_STORAGE_KEY)).toBeNull();
  });
});
