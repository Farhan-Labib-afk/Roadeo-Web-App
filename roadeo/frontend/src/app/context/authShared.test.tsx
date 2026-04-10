import { renderHook } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { AuthContext, useAuth } from "./authShared";
import type { AuthContextType } from "./authShared";

const mockAuthContext: AuthContextType = {
  user: null,
  isAuthenticated: false,
  isAuthReady: true,
  login: async () => ({ success: true }),
  register: async () => ({ success: true }),
  logout: () => {},
  syncUserFromStorage: () => {},
};

describe("useAuth", () => {
  it("throws when used outside an AuthProvider", () => {
    expect(() => renderHook(() => useAuth())).toThrow(
      "useAuth must be used within an AuthProvider",
    );
  });

  it("returns the context value when used inside an AuthProvider", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      createElement(AuthContext.Provider, { value: mockAuthContext }, children);

    const { result } = renderHook(() => useAuth(), { wrapper });

    expect(result.current).toBe(mockAuthContext);
  });

  it("exposes the correct shape: user, isAuthenticated, isAuthReady, login, register, logout, syncUserFromStorage", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      createElement(AuthContext.Provider, { value: mockAuthContext }, children);

    const { result } = renderHook(() => useAuth(), { wrapper });
    const auth = result.current;

    expect(auth.user).toBeNull();
    expect(auth.isAuthenticated).toBe(false);
    expect(auth.isAuthReady).toBe(true);
    expect(typeof auth.login).toBe("function");
    expect(typeof auth.register).toBe("function");
    expect(typeof auth.logout).toBe("function");
    expect(typeof auth.syncUserFromStorage).toBe("function");
  });

  it("reflects a logged-in user from the context", () => {
    const loggedInContext: AuthContextType = {
      ...mockAuthContext,
      isAuthenticated: true,
      user: {
        id: "user_123",
        email: "alex@example.com",
        name: "Alex",
        role: "rentee",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    };

    const wrapper = ({ children }: { children: React.ReactNode }) =>
      createElement(AuthContext.Provider, { value: loggedInContext }, children);

    const { result } = renderHook(() => useAuth(), { wrapper });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user?.email).toBe("alex@example.com");
    expect(result.current.user?.role).toBe("rentee");
  });

  it("login returns the result provided by the context", async () => {
    const contextWithLogin: AuthContextType = {
      ...mockAuthContext,
      login: async () => ({ success: false, error: "Invalid credentials" }),
    };

    const wrapper = ({ children }: { children: React.ReactNode }) =>
      createElement(AuthContext.Provider, { value: contextWithLogin }, children);

    const { result } = renderHook(() => useAuth(), { wrapper });
    const outcome = await result.current.login("a@b.com", "wrong");

    expect(outcome.success).toBe(false);
    expect(outcome.error).toBe("Invalid credentials");
  });

  it("register returns the result provided by the context", async () => {
    const contextWithRegister: AuthContextType = {
      ...mockAuthContext,
      register: async () => ({ success: true }),
    };

    const wrapper = ({ children }: { children: React.ReactNode }) =>
      createElement(AuthContext.Provider, { value: contextWithRegister }, children);

    const { result } = renderHook(() => useAuth(), { wrapper });
    const outcome = await result.current.register({
      email: "new@example.com",
      password: "pass1234",
      name: "New User",
      role: "rentee",
    });

    expect(outcome.success).toBe(true);
  });
});
