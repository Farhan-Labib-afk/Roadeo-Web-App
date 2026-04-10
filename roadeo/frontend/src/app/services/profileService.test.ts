import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import {
  fetchMe,
  patchMe,
  fetchMePreferences,
  patchMePreferences,
  fetchOwnerStatus,
  type UnifiedPreferences,
} from "./profileService";

const originalFetch = globalThis.fetch;
const originalLocalStorage = window.localStorage;

function createFetchResponse(data: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    text: async () => JSON.stringify(data),
  } as Response;
}

describe("profileService", () => {
  const getItemMock = vi.fn();
  const setItemMock = vi.fn();
  const removeItemMock = vi.fn();
  const clearMock = vi.fn();

  beforeEach(() => {
    vi.restoreAllMocks();

    getItemMock.mockImplementation((key: string) => {
      if (key === "roadeo_auth_token") return "test-token";
      return null;
    });

    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: getItemMock,
        setItem: setItemMock,
        removeItem: removeItemMock,
        clear: clearMock,
      },
      configurable: true,
    });

    globalThis.fetch = vi.fn();
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
    Object.defineProperty(window, "localStorage", {
      value: originalLocalStorage,
      configurable: true,
    });
  });

  it("fetchMe calls GET /api/me", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      createFetchResponse({
        id: "user_1",
        name: "Test User",
        email: "test@example.com",
        phone: "1234567890",
        role: "rentee",
        createdAt: "2026-01-01T00:00:00.000Z",
        profile: {
          location: "Calgary, AB",
          emailVerified: true,
          phoneVerified: true,
          idVerified: false,
        },
      }),
    );

    const result = await fetchMe("user_1");

    expect(globalThis.fetch).toHaveBeenCalledWith("http://localhost:4000/api/me", {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-token",
      },
    });

    expect(result).toEqual({
      id: "user_1",
      name: "Test User",
      email: "test@example.com",
      phone: "1234567890",
      role: "rentee",
      createdAt: "2026-01-01T00:00:00.000Z",
      location: "Calgary, AB",
      verification: {
        emailVerified: true,
        phoneVerified: true,
        idVerified: false,
        studentVerified: false,
        studentEmail: null,
      },
    });

    expect(setItemMock).not.toHaveBeenCalled();
  });

  it("patchMe sends cleaned payload to PATCH /api/me", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      createFetchResponse({
        id: "user_1",
        name: "Test User",
        email: "test@example.com",
        phone: "1234567890",
        role: "rentee",
        createdAt: "2026-01-01T00:00:00.000Z",
        profile: {
          location: "Calgary, AB",
          emailVerified: true,
          phoneVerified: true,
          idVerified: false,
        },
      }),
    );

    await patchMe("user_1", {
      name: "  Test User  ",
      email: "  TEST@EXAMPLE.COM  ",
      phone: " 1234567890 ",
      location: " Calgary, AB ",
    });

    expect(globalThis.fetch).toHaveBeenCalledWith("http://localhost:4000/api/me", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-token",
      },
      body: JSON.stringify({
        name: "Test User",
        email: "test@example.com",
        phone: "1234567890",
        location: "Calgary, AB",
      }),
    });

    expect(setItemMock).not.toHaveBeenCalled();
  });

  it("fetchMePreferences calls GET /api/me/preferences", async () => {
    const prefs: UnifiedPreferences = {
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

    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      createFetchResponse({
        activeMode: "rentee",
        notificationsEnabled: true,
        renteeDefaultDriverMode: "without",
        renteePreferredTravelZone: "province",
        renteeTypicalDailyDistanceBand: "100_250",
        ownerEnabled: false,
        ownerDefaultTravelZoneAllowed: "province",
        ownerDefaultDailyKmIncluded: 200,
        ownerExtraKmFeeDefault: "",
        ownerWithDriverOffering: false,
        ownerDefaultDriverRate: "",
      }),
    );

    const result = await fetchMePreferences("user_1");

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/me/preferences",
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-token",
        },
      },
    );

    expect(result).toEqual(prefs);
    expect(setItemMock).not.toHaveBeenCalled();
  });

  it("patchMePreferences sends partial nested updates to PATCH /api/me/preferences", async () => {
    const responsePrefs: UnifiedPreferences = {
      activeMode: "rentee",
      notificationsEnabled: true,
      rentee: {
        defaultDriverMode: "with",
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

    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      createFetchResponse({
        activeMode: "rentee",
        notificationsEnabled: true,
        renteeDefaultDriverMode: "with",
        renteePreferredTravelZone: "province",
        renteeTypicalDailyDistanceBand: "100_250",
        ownerEnabled: false,
        ownerDefaultTravelZoneAllowed: "province",
        ownerDefaultDailyKmIncluded: 200,
        ownerExtraKmFeeDefault: "",
        ownerWithDriverOffering: false,
        ownerDefaultDriverRate: "",
      }),
    );

    await patchMePreferences("user_1", {
      rentee: {
        defaultDriverMode: "with",
        preferredTravelZone: "province",
        typicalDailyDistanceBand: "100_250",
      },
    });

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/me/preferences",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-token",
        },
        body: JSON.stringify({
          rentee: {
            defaultDriverMode: "with",
            preferredTravelZone: "province",
            typicalDailyDistanceBand: "100_250",
          },
        }),
      },
    );

    expect(setItemMock).not.toHaveBeenCalled();
    expect(responsePrefs.rentee.defaultDriverMode).toBe("with");
  });

  it("fetchOwnerStatus calls GET /api/me/owner-status", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      createFetchResponse({
        ownerEnabled: true,
        listingCount: 2,
      }),
    );

    const result = await fetchOwnerStatus("user_1");

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/me/owner-status",
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-token",
        },
      },
    );

    expect(result).toEqual({
      ownerEnabled: true,
      listingCount: 2,
    });

    expect(setItemMock).not.toHaveBeenCalled();
  });
});
