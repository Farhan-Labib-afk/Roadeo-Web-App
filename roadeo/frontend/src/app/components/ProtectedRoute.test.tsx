import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { AuthContext } from "../context/authShared";
import type { AuthContextType } from "../context/authShared";
import {
  ProtectedRoute,
  GuestRoute,
  RenterGuard,
  RenteeGuard,
  AuthGuard,
} from "./ProtectedRoute";

function buildAuth(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: null,
    isAuthenticated: false,
    isAuthReady: true,
    login: async () => ({ success: true }),
    register: async () => ({ success: true }),
    logout: () => {},
    syncUserFromStorage: () => {},
    ...overrides,
  };
}

function renderInRouter(ui: React.ReactNode, auth: AuthContextType, initialPath = "/protected") {
  const router = createMemoryRouter(
    [
      { path: "/protected", element: ui },
      { path: "/login", element: <div>Login Page</div> },
      { path: "/renter/dashboard", element: <div>Renter Dashboard</div> },
      { path: "/rentee/dashboard", element: <div>Rentee Dashboard</div> },
      { path: "/admin/dashboard", element: <div>Admin Dashboard</div> },
    ],
    { initialEntries: [initialPath] },
  );

  render(
    <AuthContext.Provider value={auth}>
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  );
}

const renteeUser = {
  id: "user_1",
  email: "alex@example.com",
  name: "Alex",
  role: "rentee" as const,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const renterUser = {
  id: "user_2",
  email: "farhan@example.com",
  name: "Farhan",
  role: "renter" as const,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const adminUser = {
  id: "user_3",
  email: "ops@example.com",
  name: "Opal Admin",
  role: "admin" as const,
  createdAt: "2026-01-01T00:00:00.000Z",
};

// ─── ProtectedRoute ───────────────────────────────────────────────────────────

describe("ProtectedRoute", () => {
  it("renders nothing while auth is not ready", () => {
    renderInRouter(
      <ProtectedRoute><div>Protected</div></ProtectedRoute>,
      buildAuth({ isAuthReady: false }),
    );
    expect(screen.queryByText("Protected")).toBeNull();
    expect(screen.queryByText("Login Page")).toBeNull();
  });

  it("redirects to /login when unauthenticated", () => {
    renderInRouter(
      <ProtectedRoute><div>Protected</div></ProtectedRoute>,
      buildAuth({ isAuthenticated: false, user: null }),
    );
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("renders children when authenticated with no requiredRole", () => {
    renderInRouter(
      <ProtectedRoute><div>Protected</div></ProtectedRoute>,
      buildAuth({ isAuthenticated: true, user: renteeUser }),
    );
    expect(screen.getByText("Protected")).toBeInTheDocument();
  });

  it("renders children when user role matches requiredRole", () => {
    renderInRouter(
      <ProtectedRoute requiredRole="rentee"><div>Rentee Only</div></ProtectedRoute>,
      buildAuth({ isAuthenticated: true, user: renteeUser }),
    );
    expect(screen.getByText("Rentee Only")).toBeInTheDocument();
  });

  it("redirects renter to renter dashboard when requiredRole is rentee", () => {
    renderInRouter(
      <ProtectedRoute requiredRole="rentee"><div>Rentee Only</div></ProtectedRoute>,
      buildAuth({ isAuthenticated: true, user: renterUser }),
    );
    expect(screen.getByText("Renter Dashboard")).toBeInTheDocument();
  });

  it("redirects rentee to rentee dashboard when requiredRole is renter", () => {
    renderInRouter(
      <ProtectedRoute requiredRole="renter"><div>Renter Only</div></ProtectedRoute>,
      buildAuth({ isAuthenticated: true, user: renteeUser }),
    );
    expect(screen.getByText("Rentee Dashboard")).toBeInTheDocument();
  });

  it("passes the current path as state.from when redirecting to /login", () => {
    const router = createMemoryRouter(
      [
        { path: "/protected", element: <ProtectedRoute><div>Protected</div></ProtectedRoute> },
        { path: "/login", element: <div>Login Page</div> },
      ],
      { initialEntries: ["/protected"] },
    );

    render(
      <AuthContext.Provider value={buildAuth({ isAuthenticated: false, user: null })}>
        <RouterProvider router={router} />
      </AuthContext.Provider>,
    );

    expect(router.state.location.pathname).toBe("/login");
    expect(router.state.location.state).toMatchObject({ from: "/protected" });
  });
});

// ─── GuestRoute ───────────────────────────────────────────────────────────────

describe("GuestRoute", () => {
  it("renders nothing while auth is not ready", () => {
    renderInRouter(
      <GuestRoute><div>Login Form</div></GuestRoute>,
      buildAuth({ isAuthReady: false }),
    );
    expect(screen.queryByText("Login Form")).toBeNull();
    expect(screen.queryByText("Rentee Dashboard")).toBeNull();
  });

  it("renders children when unauthenticated", () => {
    renderInRouter(
      <GuestRoute><div>Login Form</div></GuestRoute>,
      buildAuth({ isAuthenticated: false, user: null }),
    );
    expect(screen.getByText("Login Form")).toBeInTheDocument();
  });

  it("redirects an authenticated rentee to /rentee/dashboard", () => {
    renderInRouter(
      <GuestRoute><div>Login Form</div></GuestRoute>,
      buildAuth({ isAuthenticated: true, user: renteeUser }),
    );
    expect(screen.getByText("Rentee Dashboard")).toBeInTheDocument();
  });

  it("redirects an authenticated renter to /renter/dashboard", () => {
    renderInRouter(
      <GuestRoute><div>Login Form</div></GuestRoute>,
      buildAuth({ isAuthenticated: true, user: renterUser }),
    );
    expect(screen.getByText("Renter Dashboard")).toBeInTheDocument();
  });

  it("redirects an authenticated admin to /admin/dashboard", () => {
    renderInRouter(
      <GuestRoute><div>Login Form</div></GuestRoute>,
      buildAuth({ isAuthenticated: true, user: adminUser }),
    );
    expect(screen.getByText("Admin Dashboard")).toBeInTheDocument();
  });
});

// ─── Guard wrappers ───────────────────────────────────────────────────────────

describe("RenterGuard", () => {
  it("renders children for an authenticated renter", () => {
    renderInRouter(
      <RenterGuard><div>Renter Content</div></RenterGuard>,
      buildAuth({ isAuthenticated: true, user: renterUser }),
    );
    expect(screen.getByText("Renter Content")).toBeInTheDocument();
  });

  it("redirects a rentee away from renter-only content", () => {
    renderInRouter(
      <RenterGuard><div>Renter Content</div></RenterGuard>,
      buildAuth({ isAuthenticated: true, user: renteeUser }),
    );
    expect(screen.getByText("Rentee Dashboard")).toBeInTheDocument();
  });
});

describe("RenteeGuard", () => {
  it("renders children for an authenticated rentee", () => {
    renderInRouter(
      <RenteeGuard><div>Rentee Content</div></RenteeGuard>,
      buildAuth({ isAuthenticated: true, user: renteeUser }),
    );
    expect(screen.getByText("Rentee Content")).toBeInTheDocument();
  });

  it("redirects a renter away from rentee-only content", () => {
    renderInRouter(
      <RenteeGuard><div>Rentee Content</div></RenteeGuard>,
      buildAuth({ isAuthenticated: true, user: renterUser }),
    );
    expect(screen.getByText("Renter Dashboard")).toBeInTheDocument();
  });
});

describe("AuthGuard", () => {
  it("renders children for any authenticated user", () => {
    renderInRouter(
      <AuthGuard><div>Auth Content</div></AuthGuard>,
      buildAuth({ isAuthenticated: true, user: renteeUser }),
    );
    expect(screen.getByText("Auth Content")).toBeInTheDocument();
  });

  it("redirects unauthenticated users to /login", () => {
    renderInRouter(
      <AuthGuard><div>Auth Content</div></AuthGuard>,
      buildAuth({ isAuthenticated: false, user: null }),
    );
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });
});

describe("AdminGuard", () => {
  it("renders children for an authenticated admin", () => {
    renderInRouter(
      <ProtectedRoute requiredRole="admin"><div>Admin Content</div></ProtectedRoute>,
      buildAuth({ isAuthenticated: true, user: adminUser }),
    );
    expect(screen.getByText("Admin Content")).toBeInTheDocument();
  });

  it("redirects a renter away from admin-only content", () => {
    renderInRouter(
      <ProtectedRoute requiredRole="admin"><div>Admin Content</div></ProtectedRoute>,
      buildAuth({ isAuthenticated: true, user: renterUser }),
    );
    expect(screen.getByText("Renter Dashboard")).toBeInTheDocument();
  });
});
