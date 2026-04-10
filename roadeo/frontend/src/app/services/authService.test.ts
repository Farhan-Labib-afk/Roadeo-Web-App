import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loginWithBackend,
  registerWithBackend,
  fetchCurrentUser,
  logoutFromBackend,
  AuthServiceError,
} from "./authService";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}

function buildUserPayload(overrides: Record<string, unknown> = {}) {
  return {
    id: "user_123",
    email: "alex@example.com",
    name: "Alex Rentee",
    role: "rentee" as const,
    phone: "+14031234567",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("authService", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
    sessionStorage.clear();
  });

  describe("loginWithBackend", () => {
    it("POSTs trimmed and lowercased credentials, stores token, and returns user", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ token: "jwt-token", user: buildUserPayload() }),
      );

      const user = await loginWithBackend("  Alex@Example.COM  ", "pass123");

      expect(user).toMatchObject({
        id: "user_123",
        email: "alex@example.com",
        name: "Alex Rentee",
        role: "rentee",
      });
      expect(localStorage.getItem("roadeo_auth_token")).toBe("jwt-token");

      const [url, requestInit] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("http://localhost:4000/api/auth/login");
      expect(requestInit?.method).toBe("POST");
      expect(requestInit?.body).toBe(
        JSON.stringify({ email: "alex@example.com", password: "pass123" }),
      );
    });

    it("unwraps the data envelope shape from the backend", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ data: { token: "jwt-token-envelope", user: buildUserPayload() } }),
      );

      const user = await loginWithBackend("alex@example.com", "pass123");

      expect(user.id).toBe("user_123");
      expect(localStorage.getItem("roadeo_auth_token")).toBe("jwt-token-envelope");
    });

    it("throws when the response is missing token or user", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ token: "jwt-token" }));

      await expect(loginWithBackend("alex@example.com", "pass123")).rejects.toThrow(
        "Invalid auth payload: missing token or user",
      );
    });

    it("throws AuthServiceError on 401 with structured error payload", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } },
          { status: 401 },
        ),
      );

      await expect(loginWithBackend("alex@example.com", "wrong")).rejects.toMatchObject({
        name: "AuthServiceError",
        status: 401,
        code: "INVALID_CREDENTIALS",
        message: "Email or password is incorrect.",
      });
    });

    it("does not store a token when login fails", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ error: { code: "INVALID_CREDENTIALS", message: "Bad credentials." } }, { status: 401 }),
      );

      await expect(loginWithBackend("alex@example.com", "wrong")).rejects.toThrow();
      expect(localStorage.getItem("roadeo_auth_token")).toBeNull();
    });
  });

  describe("registerWithBackend", () => {
    it("POSTs trimmed registration fields and resolves on success", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({}, { status: 201 }));

      await expect(
        registerWithBackend({
          email: "  New@Example.COM  ",
          password: "securepass",
          name: "  New User  ",
          role: "renter",
          phone: "  +14031234567  ",
        }),
      ).resolves.toBeUndefined();

      const [url, requestInit] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("http://localhost:4000/api/auth/register");
      expect(requestInit?.method).toBe("POST");
      expect(requestInit?.body).toBe(
        JSON.stringify({
          email: "new@example.com",
          password: "securepass",
          name: "New User",
          role: "renter",
          phone: "+14031234567",
        }),
      );
    });

    it("omits phone field when not provided", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({}, { status: 201 }));

      await registerWithBackend({
        email: "alex@example.com",
        password: "pass",
        name: "Alex",
        role: "rentee",
      });

      const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
      expect(body).not.toHaveProperty("phone");
    });

    it("omits phone field when phone is blank whitespace", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({}, { status: 201 }));

      await registerWithBackend({
        email: "alex@example.com",
        password: "pass",
        name: "Alex",
        role: "rentee",
        phone: "   ",
      });

      const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
      expect(body).not.toHaveProperty("phone");
    });

    it("throws AuthServiceError on 409 when email is already in use", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "EMAIL_TAKEN", message: "An account with this email already exists." } },
          { status: 409 },
        ),
      );

      await expect(
        registerWithBackend({ email: "taken@example.com", password: "pass", name: "X", role: "rentee" }),
      ).rejects.toMatchObject({
        name: "AuthServiceError",
        status: 409,
        code: "EMAIL_TAKEN",
      });
    });
  });

  describe("fetchCurrentUser", () => {
    it("fetches the current user with the stored token", async () => {
      localStorage.setItem("roadeo_auth_token", "stored-token");
      fetchMock.mockResolvedValueOnce(jsonResponse(buildUserPayload()));

      const user = await fetchCurrentUser();

      expect(user).toMatchObject({ id: "user_123", role: "rentee" });

      const [url, requestInit] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("http://localhost:4000/api/me");
      expect(requestInit?.method).toBe("GET");
      expect(requestInit?.headers).toMatchObject({
        Authorization: "Bearer stored-token",
      });
    });

    it("uses a token passed via options over the stored token", async () => {
      localStorage.setItem("roadeo_auth_token", "stored-token");
      fetchMock.mockResolvedValueOnce(jsonResponse(buildUserPayload()));

      await fetchCurrentUser({ token: "override-token" });

      const [, requestInit] = fetchMock.mock.calls[0];
      expect(requestInit?.headers).toMatchObject({ Authorization: "Bearer override-token" });
    });

    it("unwraps the data envelope shape", async () => {
      localStorage.setItem("roadeo_auth_token", "stored-token");
      fetchMock.mockResolvedValueOnce(jsonResponse({ data: buildUserPayload() }));

      const user = await fetchCurrentUser();

      expect(user.id).toBe("user_123");
    });

    it("throws TOKEN_MISSING AuthServiceError when no token is available", async () => {
      await expect(fetchCurrentUser()).rejects.toMatchObject({
        name: "AuthServiceError",
        status: 401,
        code: "TOKEN_MISSING",
        message: "Missing authentication token",
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("throws AuthServiceError on 401 from the server", async () => {
      localStorage.setItem("roadeo_auth_token", "expired-token");
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "TOKEN_EXPIRED", message: "Token has expired." } },
          { status: 401 },
        ),
      );

      await expect(fetchCurrentUser()).rejects.toMatchObject({
        name: "AuthServiceError",
        status: 401,
        code: "TOKEN_EXPIRED",
      });
    });

    it("throws when user payload is missing required fields", async () => {
      localStorage.setItem("roadeo_auth_token", "stored-token");
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ id: "user_123", email: "alex@example.com" /* missing name and role */ }),
      );

      await expect(fetchCurrentUser()).rejects.toThrow("Invalid auth payload: missing user fields");
    });

    it("accepts admin users from the backend session payload", async () => {
      localStorage.setItem("roadeo_auth_token", "stored-token");
      fetchMock.mockResolvedValueOnce(
        jsonResponse(buildUserPayload({ role: "admin" })),
      );

      await expect(fetchCurrentUser()).resolves.toMatchObject({
        role: "admin",
      });
    });

    it("defaults createdAt to epoch when the field is absent", async () => {
      localStorage.setItem("roadeo_auth_token", "stored-token");
      const { id, email, name, role, phone } = buildUserPayload();
      const withoutCreatedAt = { id, email, name, role, phone };
      fetchMock.mockResolvedValueOnce(jsonResponse(withoutCreatedAt));

      const user = await fetchCurrentUser();

      expect(user.createdAt).toBe(new Date(0).toISOString());
    });
  });

  describe("logoutFromBackend", () => {
    it("clears the stored token and POSTs to the logout endpoint", async () => {
      localStorage.setItem("roadeo_auth_token", "logout-token");
      fetchMock.mockResolvedValueOnce(jsonResponse({}));

      await logoutFromBackend();

      expect(localStorage.getItem("roadeo_auth_token")).toBeNull();

      const [url, requestInit] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("http://localhost:4000/api/auth/logout");
      expect(requestInit?.method).toBe("POST");
      expect(requestInit?.headers).toMatchObject({
        Authorization: "Bearer logout-token",
      });
    });

    it("clears the token locally and does not fetch when no token is stored", async () => {
      await logoutFromBackend();

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("resolves silently when the logout request fails (server unreachable)", async () => {
      localStorage.setItem("roadeo_auth_token", "logout-token");
      fetchMock.mockRejectedValueOnce(new Error("Network error"));

      await expect(logoutFromBackend()).resolves.toBeUndefined();
      expect(localStorage.getItem("roadeo_auth_token")).toBeNull();
    });
  });

  describe("AuthServiceError", () => {
    it("is an instance of both AuthServiceError and Error", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ error: { code: "SERVER_ERROR", message: "Oops." } }, { status: 500 }),
      );

      localStorage.setItem("roadeo_auth_token", "token");
      let caught: unknown;
      try {
        await fetchCurrentUser();
      } catch (e) {
        caught = e;
      }

      expect(caught).toBeInstanceOf(AuthServiceError);
      expect(caught).toBeInstanceOf(Error);
    });

    it("includes details from the error payload", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "VALIDATION_ERROR", message: "Invalid input.", details: { field: "email" } } },
          { status: 422 },
        ),
      );

      await expect(
        registerWithBackend({ email: "bad", password: "x", name: "X", role: "rentee" }),
      ).rejects.toMatchObject({
        name: "AuthServiceError",
        status: 422,
        code: "VALIDATION_ERROR",
        details: { field: "email" },
      });
    });

    it("falls back to REQUEST_FAILED and a generic message when error payload is absent", async () => {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));

      await expect(loginWithBackend("alex@example.com", "pass")).rejects.toMatchObject({
        name: "AuthServiceError",
        status: 500,
        code: "REQUEST_FAILED",
        message: "Request failed with status 500",
      });
    });
  });

  describe("VITE_API_URL environment variable", () => {
    it("uses the custom API base URL when VITE_API_URL is set", async () => {
      vi.stubEnv("VITE_API_URL", "https://api.example.com");
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ token: "jwt", user: buildUserPayload() }),
      );

      await loginWithBackend("alex@example.com", "pass");

      const [url] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("https://api.example.com/api/auth/login");
      vi.unstubAllEnvs();
    });

    it("strips a trailing slash from VITE_API_URL", async () => {
      vi.stubEnv("VITE_API_URL", "https://api.example.com/");
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ token: "jwt", user: buildUserPayload() }),
      );

      await loginWithBackend("alex@example.com", "pass");

      const [url] = fetchMock.mock.calls[0];
      expect(String(url)).not.toContain("//api/");
      vi.unstubAllEnvs();
    });
  });
});
