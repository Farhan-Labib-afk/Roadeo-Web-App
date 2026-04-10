import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getToken,
  setToken,
  clearToken,
  apiFetch,
  ApiError,
} from "./api";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}

describe("api", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
    vi.unstubAllEnvs();
  });

  // ─── Token helpers ────────────────────────────────────────────────────────

  describe("getToken / setToken / clearToken", () => {
    it("returns null when no token is stored", () => {
      expect(getToken()).toBeNull();
    });

    it("stores and retrieves a token", () => {
      setToken("my-jwt");
      expect(getToken()).toBe("my-jwt");
    });

    it("removes the token on clearToken", () => {
      setToken("my-jwt");
      clearToken();
      expect(getToken()).toBeNull();
    });

    it("overwrites a previously stored token", () => {
      setToken("old-jwt");
      setToken("new-jwt");
      expect(getToken()).toBe("new-jwt");
    });
  });

  // ─── ApiError ─────────────────────────────────────────────────────────────

  describe("ApiError", () => {
    it("is an instance of both ApiError and Error", () => {
      const err = new ApiError(404, "NOT_FOUND", "Not found.");
      expect(err).toBeInstanceOf(ApiError);
      expect(err).toBeInstanceOf(Error);
      expect(err.name).toBe("ApiError");
    });

    it("exposes status, code, message, and details", () => {
      const err = new ApiError(422, "VALIDATION_ERROR", "Invalid input.", { field: "email" });
      expect(err.status).toBe(422);
      expect(err.code).toBe("VALIDATION_ERROR");
      expect(err.message).toBe("Invalid input.");
      expect(err.details).toEqual({ field: "email" });
    });

    it("isAuthError returns true only for 401", () => {
      expect(new ApiError(401, "TOKEN_EXPIRED", "Expired").isAuthError()).toBe(true);
      expect(new ApiError(403, "FORBIDDEN", "Forbidden").isAuthError()).toBe(false);
    });

    it("isPermissionError returns true only for 403", () => {
      expect(new ApiError(403, "FORBIDDEN", "Forbidden").isPermissionError()).toBe(true);
      expect(new ApiError(401, "TOKEN_EXPIRED", "Expired").isPermissionError()).toBe(false);
    });

    it("isValidationError returns true for 400 and 422", () => {
      expect(new ApiError(400, "BAD_REQUEST", "Bad request").isValidationError()).toBe(true);
      expect(new ApiError(422, "UNPROCESSABLE", "Invalid").isValidationError()).toBe(true);
      expect(new ApiError(404, "NOT_FOUND", "Not found").isValidationError()).toBe(false);
    });
  });

  // ─── apiFetch — URL building ──────────────────────────────────────────────

  describe("apiFetch — URL building", () => {
    it("prepends VITE_API_URL when set", async () => {
      vi.stubEnv("VITE_API_URL", "http://localhost:4000");
      fetchMock.mockResolvedValueOnce(jsonResponse({ id: "1" }));

      await apiFetch("/users/1");

      expect(String(fetchMock.mock.calls[0][0])).toBe("http://localhost:4000/users/1");
    });

    it("strips trailing slash from VITE_API_URL", async () => {
      vi.stubEnv("VITE_API_URL", "http://localhost:4000/");
      fetchMock.mockResolvedValueOnce(jsonResponse({}));

      await apiFetch("/me");

      expect(String(fetchMock.mock.calls[0][0])).toBe("http://localhost:4000/me");
    });

    it("falls back to /api prefix when VITE_API_URL is not set", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({}));

      await apiFetch("/me");

      expect(String(fetchMock.mock.calls[0][0])).toBe("/api/me");
    });

    it("avoids doubling /api when path already starts with /api/", async () => {
      vi.stubEnv("VITE_API_URL", "http://localhost:4000");
      fetchMock.mockResolvedValueOnce(jsonResponse({}));

      await apiFetch("/api/me");

      expect(String(fetchMock.mock.calls[0][0])).toBe("http://localhost:4000/me");
    });

    it("appends query string parameters, omitting undefined values", async () => {
      vi.stubEnv("VITE_API_URL", "http://localhost:4000");
      fetchMock.mockResolvedValueOnce(jsonResponse([]));

      await apiFetch("/cars", { query: { city: "Calgary", page: 2, active: true, extra: undefined } });

      const url = new URL(String(fetchMock.mock.calls[0][0]));
      expect(url.pathname).toBe("/cars");
      expect(url.searchParams.get("city")).toBe("Calgary");
      expect(url.searchParams.get("page")).toBe("2");
      expect(url.searchParams.get("active")).toBe("true");
      expect(url.searchParams.has("extra")).toBe(false);
    });

    it("adds no query string when query object is empty", async () => {
      vi.stubEnv("VITE_API_URL", "http://localhost:4000");
      fetchMock.mockResolvedValueOnce(jsonResponse({}));

      await apiFetch("/me", { query: {} });

      expect(String(fetchMock.mock.calls[0][0])).toBe("http://localhost:4000/me");
    });
  });

  // ─── apiFetch — headers ───────────────────────────────────────────────────

  describe("apiFetch — headers", () => {
    it("injects Authorization header when a token is stored", async () => {
      setToken("stored-jwt");
      fetchMock.mockResolvedValueOnce(jsonResponse({}));

      await apiFetch("/me");

      expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
        Authorization: "Bearer stored-jwt",
        "Content-Type": "application/json",
      });
    });

    it("omits Authorization header when no token is stored", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({}));

      await apiFetch("/me");

      expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty("Authorization");
    });

    it("merges extra headers with the auto-injected headers", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({}));

      await apiFetch("/me", { headers: { "X-Custom": "value" } });

      expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
        "Content-Type": "application/json",
        "X-Custom": "value",
      });
    });

    it("allows extra headers to override Content-Type", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({}));

      await apiFetch("/upload", { headers: { "Content-Type": "multipart/form-data" } });

      expect((fetchMock.mock.calls[0][1]?.headers as Record<string, string>)["Content-Type"]).toBe(
        "multipart/form-data",
      );
    });
  });

  // ─── apiFetch — response handling ────────────────────────────────────────

  describe("apiFetch — response handling", () => {
    it("returns the parsed JSON body directly", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ id: "user_1", name: "Alex" }));

      const result = await apiFetch<{ id: string; name: string }>("/me");

      expect(result).toEqual({ id: "user_1", name: "Alex" });
    });

    it("unwraps a { data: T } success envelope", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ data: { id: "user_1", name: "Alex" } }));

      const result = await apiFetch<{ id: string; name: string }>("/me");

      expect(result).toEqual({ id: "user_1", name: "Alex" });
    });

    it("returns undefined for 204 No Content without parsing the body", async () => {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

      const result = await apiFetch("/logout");

      expect(result).toBeUndefined();
    });

    it("passes the method and body through to fetch", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ token: "jwt" }, { status: 201 }));

      await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "a@b.com", password: "pass" }),
      });

      expect(fetchMock.mock.calls[0][1]?.method).toBe("POST");
      expect(fetchMock.mock.calls[0][1]?.body).toBe(
        JSON.stringify({ email: "a@b.com", password: "pass" }),
      );
    });
  });

  // ─── apiFetch — error handling ────────────────────────────────────────────

  describe("apiFetch — error handling", () => {
    it("throws ApiError with backend code and message on 4xx", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } },
          { status: 401 },
        ),
      );

      await expect(apiFetch("/auth/login")).rejects.toMatchObject({
        name: "ApiError",
        status: 401,
        code: "INVALID_CREDENTIALS",
        message: "Email or password is incorrect.",
      });
    });

    it("throws ApiError with backend details field when present", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "VALIDATION_ERROR", message: "Bad input.", details: { field: "email" } } },
          { status: 422 },
        ),
      );

      await expect(apiFetch("/register")).rejects.toMatchObject({
        name: "ApiError",
        status: 422,
        details: { field: "email" },
      });
    });

    it("falls back to REQUEST_FAILED code and generic message when error body is absent", async () => {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));

      await expect(apiFetch("/me")).rejects.toMatchObject({
        name: "ApiError",
        status: 500,
        code: "REQUEST_FAILED",
        message: "Request failed with status 500",
      });
    });

    it("falls back to REQUEST_FAILED when error body is non-JSON", async () => {
      fetchMock.mockResolvedValueOnce(
        new Response("Internal Server Error", { status: 500 }),
      );

      await expect(apiFetch("/me")).rejects.toMatchObject({
        name: "ApiError",
        status: 500,
        code: "REQUEST_FAILED",
      });
    });

    it("throws ApiError on 403", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ error: { code: "FORBIDDEN", message: "Access denied." } }, { status: 403 }),
      );

      await expect(apiFetch("/admin")).rejects.toMatchObject({
        name: "ApiError",
        status: 403,
        code: "FORBIDDEN",
      });
    });
  });
});
