import { act, render, screen, waitFor } from "@testing-library/react";
import { StrictMode, useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTH_TOKEN_STORAGE_KEY,
  AUTH_USER_STORAGE_KEY,
  writeCachedAuthUser,
} from "../services/authStorage";
import { AuthProvider } from "./AuthContext";
import type { AuthContextType } from "./authShared";
import { useAuth } from "./authShared";

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  logoutFromBackendMock,
} = vi.hoisted(() => ({
  MockAuthServiceError: class MockAuthServiceError extends Error {
    status: number;
    code: string;

    constructor(message: string, status: number, code: string) {
      super(message);
      this.name = "AuthServiceError";
      this.status = status;
      this.code = code;
    }
  },
  fetchCurrentUserMock: vi.fn(),
  loginWithBackendMock: vi.fn(),
  registerWithBackendMock: vi.fn(),
  logoutFromBackendMock: vi.fn(),
}));

vi.mock("../services/authService", () => ({
  AuthServiceError: MockAuthServiceError,
  fetchCurrentUser: fetchCurrentUserMock,
  loginWithBackend: loginWithBackendMock,
  registerWithBackend: registerWithBackendMock,
  logoutFromBackend: logoutFromBackendMock,
}));

let latestAuth: AuthContextType | null = null;

function AuthProbe() {
  const auth = useAuth();

  useEffect(() => {
    latestAuth = auth;
  }, [auth]);

  return (
    <div>
      <div data-testid="ready">{auth.isAuthReady ? "ready" : "pending"}</div>
      <div data-testid="authenticated">{auth.isAuthenticated ? "yes" : "no"}</div>
      <div data-testid="user-email">{auth.user?.email ?? "none"}</div>
      <div data-testid="user-role">{auth.user?.role ?? "none"}</div>
    </div>
  );
}

function renderAuthProvider() {
  return render(
    <AuthProvider>
      <AuthProbe />
    </AuthProvider>,
  );
}

function renderStrictAuthProvider() {
  return render(
    <StrictMode>
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    </StrictMode>,
  );
}

describe("AuthProvider", () => {
  beforeEach(() => {
    latestAuth = null;
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    logoutFromBackendMock.mockReset();
    logoutFromBackendMock.mockImplementation(async () => {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    });
    localStorage.clear();
    sessionStorage.clear();
    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
  });

  it("rehydrates the authenticated user from the stored token on bootstrap", async () => {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "bootstrap-token");
    fetchCurrentUserMock.mockResolvedValue({
      id: "user_bootstrap",
      email: "bootstrap@example.com",
      name: "Bootstrap User",
      role: "rentee",
      createdAt: "2026-03-22T10:00:00Z",
    });

    renderAuthProvider();

    expect(screen.getByTestId("ready")).toHaveTextContent("pending");

    await waitFor(() => {
      expect(fetchCurrentUserMock).toHaveBeenCalledWith({ token: "bootstrap-token" });
    });

    expect(screen.getByTestId("ready")).toHaveTextContent("ready");
    expect(screen.getByTestId("authenticated")).toHaveTextContent("yes");
    expect(screen.getByTestId("user-email")).toHaveTextContent("bootstrap@example.com");
    expect(screen.getByTestId("user-role")).toHaveTextContent("rentee");
  });

  it("rehydrates correctly in Strict Mode when a stored token exists", async () => {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "strict-token");
    fetchCurrentUserMock.mockResolvedValue({
      id: "user_strict",
      email: "strict@example.com",
      name: "Strict User",
      role: "renter",
      createdAt: "2026-03-22T10:00:00Z",
    });

    renderStrictAuthProvider();

    expect(screen.getByTestId("ready")).toHaveTextContent("pending");

    await waitFor(() => {
      expect(fetchCurrentUserMock).toHaveBeenCalledWith({ token: "strict-token" });
      expect(screen.getByTestId("ready")).toHaveTextContent("ready");
    });

    expect(screen.getByTestId("authenticated")).toHaveTextContent("yes");
    expect(screen.getByTestId("user-email")).toHaveTextContent("strict@example.com");
    expect(screen.getByTestId("user-role")).toHaveTextContent("renter");
  });

  it("clears stale tokens when bootstrap rehydration returns 401", async () => {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "stale-token");
    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Token expired", 401, "TOKEN_EXPIRED"),
    );

    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByTestId("ready")).toHaveTextContent("ready");
    });

    expect(screen.getByTestId("authenticated")).toHaveTextContent("no");
    expect(screen.getByTestId("user-email")).toHaveTextContent("none");
    expect(localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("falls back to the cached authenticated user when bootstrap hits a connectivity error", async () => {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "offline-token");
    writeCachedAuthUser({
      id: "user_cached",
      email: "cached@example.com",
      name: "Cached User",
      role: "renter",
      createdAt: "2026-04-08T10:00:00Z",
    });
    fetchCurrentUserMock.mockRejectedValue(new TypeError("Failed to fetch"));

    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByTestId("ready")).toHaveTextContent("ready");
    });

    expect(screen.getByTestId("authenticated")).toHaveTextContent("yes");
    expect(screen.getByTestId("user-email")).toHaveTextContent("cached@example.com");
    expect(screen.getByTestId("user-role")).toHaveTextContent("renter");
  });

  it("logs in with backend-authenticated user data and ignores the requested session role", async () => {
    renderAuthProvider();

    loginWithBackendMock.mockResolvedValue({
      id: "user_login",
      email: "login@example.com",
      name: "Login User",
      role: "rentee",
      createdAt: "2026-03-22T10:00:00Z",
    });

    let result: Awaited<ReturnType<AuthContextType["login"]>> | undefined;

    await act(async () => {
      result = await latestAuth!.login("LOGIN@Example.com", "password123", "renter");
    });

    expect(result).toEqual({ success: true });
    expect(loginWithBackendMock).toHaveBeenCalledWith("login@example.com", "password123");
    expect(screen.getByTestId("authenticated")).toHaveTextContent("yes");
    expect(screen.getByTestId("user-role")).toHaveTextContent("rentee");
  });

  it("surfaces backend login failures without authenticating the user", async () => {
    renderAuthProvider();

    loginWithBackendMock.mockRejectedValue(
      new MockAuthServiceError("Invalid email or password", 401, "INVALID_CREDENTIALS"),
    );

    let result: Awaited<ReturnType<AuthContextType["login"]>> | undefined;

    await act(async () => {
      result = await latestAuth!.login("bad@example.com", "wrong-password");
    });

    expect(result).toEqual({ success: false, error: "Invalid email or password" });
    expect(screen.getByTestId("authenticated")).toHaveTextContent("no");
    expect(screen.getByTestId("user-email")).toHaveTextContent("none");
  });

  it("clears stale local auth state when a login attempt fails", async () => {
    renderAuthProvider();

    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "stale-login-token");
    writeCachedAuthUser({
      id: "user_cached_login",
      email: "cached-login@example.com",
      name: "Cached Login User",
      role: "renter",
      createdAt: "2026-04-08T10:00:00Z",
    });
    loginWithBackendMock.mockRejectedValue(
      new MockAuthServiceError("Invalid email or password", 401, "INVALID_CREDENTIALS"),
    );

    await act(async () => {
      await latestAuth!.login("cached-login@example.com", "wrong-password");
    });

    expect(localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(AUTH_USER_STORAGE_KEY)).toBeNull();
    expect(screen.getByTestId("authenticated")).toHaveTextContent("no");
  });

  it("surfaces unexpected login errors instead of collapsing them into a generic fallback", async () => {
    renderAuthProvider();

    loginWithBackendMock.mockRejectedValue(new Error("Temporary network issue"));

    let result: Awaited<ReturnType<AuthContextType["login"]>> | undefined;

    await act(async () => {
      result = await latestAuth!.login("rentee@example.com", "password123");
    });

    expect(result).toEqual({ success: false, error: "Temporary network issue" });
    expect(screen.getByTestId("authenticated")).toHaveTextContent("no");
  });

  it("registers successfully without auto-login or token persistence", async () => {
    renderAuthProvider();

    registerWithBackendMock.mockResolvedValue(undefined);

    let result: Awaited<ReturnType<AuthContextType["register"]>> | undefined;

    await act(async () => {
      result = await latestAuth!.register({
        email: "register@example.com",
        password: "password123",
        name: "Register User",
        role: "renter",
        phone: "1234567890",
      });
    });

    expect(result).toEqual({ success: true });
    expect(screen.getByTestId("authenticated")).toHaveTextContent("no");
    expect(screen.getByTestId("user-email")).toHaveTextContent("none");
    expect(localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("clears token-backed auth state on logout", async () => {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "logout-token");
    fetchCurrentUserMock.mockResolvedValue({
      id: "user_logout",
      email: "logout@example.com",
      name: "Logout User",
      role: "renter",
      createdAt: "2026-03-22T10:00:00Z",
    });

    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("logout@example.com");
    });

    await act(async () => {
      latestAuth!.logout();
    });

    expect(screen.getByTestId("authenticated")).toHaveTextContent("no");
    expect(screen.getByTestId("user-email")).toHaveTextContent("none");
    expect(localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(logoutFromBackendMock).toHaveBeenCalled();
  });

  it("rehydrates on demand through syncUserFromStorage without needing local user storage", async () => {
    renderAuthProvider();

    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "sync-token");
    fetchCurrentUserMock.mockResolvedValue({
      id: "user_sync",
      email: "sync@example.com",
      name: "Sync User",
      role: "renter",
      createdAt: "2026-03-22T10:00:00Z",
    });

    act(() => {
      latestAuth!.syncUserFromStorage();
    });

    await waitFor(() => {
      expect(fetchCurrentUserMock).toHaveBeenCalledWith({ token: "sync-token" });
      expect(screen.getByTestId("authenticated")).toHaveTextContent("yes");
    });

    expect(screen.getByTestId("user-role")).toHaveTextContent("renter");
  });
});
