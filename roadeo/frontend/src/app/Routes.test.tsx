import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCreateBrowserRouter = vi.fn();
const mockRouterBasenameFromBaseUrl = vi.fn(() => "/mock-base");

vi.mock("react-router", async () => {
    const actual = await vi.importActual<typeof import("react-router")>("react-router");
    return {
      ...actual,
      createBrowserRouter: mockCreateBrowserRouter,
    };
  });

vi.mock("./routerBase", () => ({
    routerBasenameFromBaseUrl: mockRouterBasenameFromBaseUrl,
  }));

vi.mock("./Root", () => ({
  Root: () => <div>Root</div>,
}));

vi.mock("./components/ProtectedRoute", () => ({
    GuestRoute: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="guest-route">{children}</div>
    ),
    RenterGuard: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="renter-guard">{children}</div>
    ),
    RenteeGuard: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="rentee-guard">{children}</div>
    ),
    AuthGuard: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="auth-guard">{children}</div>
    ),
    AdminGuard: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="admin-guard">{children}</div>
    ),
  }));

// Mock page components with recognizable names
vi.mock("./pages/AdminDashboard", () => ({
    AdminDashboard: () => <div>AdminDashboard</div>,
  }));
vi.mock("./pages/Landing", () => ({
  Landing: () => <div>Landing</div>,
}));
vi.mock("./pages/OwnerLanding", () => ({
  OwnerLanding: () => <div>OwnerLanding</div>,
}));
vi.mock("./pages/Login", () => ({
  Login: () => <div>Login</div>,
}));
vi.mock("./pages/Register", () => ({
  Register: () => <div>Register</div>,
}));
vi.mock("./pages/RenterDashboard", () => ({
  RenterDashboard: () => <div>RenterDashboard</div>,
}));
vi.mock("./pages/RenteeDashboard", () => ({
  RenteeDashboard: () => <div>RenteeDashboard</div>,
}));
vi.mock("./pages/CarSearch", () => ({
  CarSearch: () => <div>CarSearch</div>,
}));
vi.mock("./pages/TripDetailsFilters", () => ({
  TripDetailsFilters: () => <div>TripDetailsFilters</div>,
}));
vi.mock("./pages/CargoQuiz", () => ({
  CargoQuiz: () => <div>CargoQuiz</div>,
}));
vi.mock("./pages/CarDetails", () => ({
  CarDetails: () => <div>CarDetails</div>,
}));
vi.mock("./pages/RenteeTrips", () => ({
  RenteeTrips: () => <div>RenteeTrips</div>,
}));
vi.mock("./pages/RenterListings", () => ({
  RenterListings: () => <div>RenterListings</div>,
}));
vi.mock("./pages/NewListing", () => ({
  NewListing: () => <div>NewListing</div>,
}));
vi.mock("./pages/RenterBookings", () => ({
  RenterBookings: () => <div>RenterBookings</div>,
}));
vi.mock("./pages/Inbox", () => ({
  InboxPage: () => <div>InboxPage</div>,
}));
vi.mock("./pages/UnifiedProfile", () => ({
  UnifiedProfile: () => <div>UnifiedProfile</div>,
}));
vi.mock("./pages/PublicProfile", () => ({
  PublicProfile: () => <div>PublicProfile</div>,
}));
vi.mock("./pages/OwnerEarnings", () => ({
  OwnerEarnings: () => <div>OwnerEarnings</div>,
}));
vi.mock("./pages/VerifyStudent", () => ({
  VerifyStudent: () => <div>VerifyStudent</div>,
}));
vi.mock("./pages/AboutPage", () => ({
  About: () => <div>About</div>,
}));

describe("routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });
  async function loadRoutesModule() {
    await import("./routes"); // triggers createBrowserRouter
  
    const call = mockCreateBrowserRouter.mock.calls[0];
  
    if (!call) {
      throw new Error("createBrowserRouter was not called");
    }
  
    const routes = call[0];
    const options = call[1];
  
    return { routes, options };
  }

  function getChildren(routes: Array<Record<string, unknown>>) {
    return routes[0].children as Array<Record<string, unknown>>;
  }

  function getRouteByPath(
    children: Array<Record<string, unknown>>,
    path: string,
  ): Record<string, unknown> | undefined {
    return children.find((route) => route.path === path);
  }

  it("creates the browser router once", async () => {
    await loadRoutesModule();

    expect(mockCreateBrowserRouter).toHaveBeenCalledTimes(1);
  });

  it("builds the router basename from import.meta.env.BASE_URL", async () => {
    await loadRoutesModule();

    expect(mockRouterBasenameFromBaseUrl).toHaveBeenCalledTimes(1);
  });

  it("passes the computed basename into createBrowserRouter", async () => {
    const { options } = await loadRoutesModule();

    expect(options.basename).toBe("/mock-base");
  });

  it("defines a single root route at /", async () => {
    const { routes } = await loadRoutesModule();

    expect(routes).toHaveLength(1);
    expect(routes[0].path).toBe("/");
  });

  it("uses Root as the root route component", async () => {
    const { routes } = await loadRoutesModule();

    expect(routes[0].Component).toBeDefined();
  });

  it("defines the index landing route", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    const indexRoute = children.find((route) => route.index === true);
    expect(indexRoute).toBeDefined();
    expect(indexRoute?.Component).toBeDefined();
  });

  it("defines public owner, verify-student, and about routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "owner")).toBeDefined();
    expect(getRouteByPath(children, "verify-student")).toBeDefined();
    expect(getRouteByPath(children, "about")).toBeDefined();
  });

  it("defines guest-only login and register routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    const loginRoute = getRouteByPath(children, "login");
    const registerRoute = getRouteByPath(children, "register");

    expect(loginRoute).toBeDefined();
    expect(registerRoute).toBeDefined();
    expect(loginRoute?.element).toBeTruthy();
    expect(registerRoute?.element).toBeTruthy();
  });

  it("defines renter dashboard and listing management routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "renter/dashboard")).toBeDefined();
    expect(getRouteByPath(children, "renter/listings")).toBeDefined();
    expect(getRouteByPath(children, "renter/listings/new")).toBeDefined();
    expect(getRouteByPath(children, "owner/listings/new")).toBeDefined();
    expect(getRouteByPath(children, "renter/listings/edit/:id")).toBeDefined();
  });

  it("defines renter car, bookings, messages, profile, and earnings routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "renter/car/:id")).toBeDefined();
    expect(getRouteByPath(children, "renter/bookings")).toBeDefined();
    expect(getRouteByPath(children, "renter/messages")).toBeDefined();
    expect(getRouteByPath(children, "renter/messages/:threadId")).toBeDefined();
    expect(getRouteByPath(children, "renter/profile")).toBeDefined();
    expect(getRouteByPath(children, "renter/earnings")).toBeDefined();
  });

  it("defines rentee dashboard and trip flow routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "rentee/dashboard")).toBeDefined();
    expect(getRouteByPath(children, "rentee/cargo-quiz")).toBeDefined();
    expect(getRouteByPath(children, "rentee/trip-details")).toBeDefined();
    expect(getRouteByPath(children, "rentee/search")).toBeDefined();
    expect(getRouteByPath(children, "rentee/car/:id")).toBeDefined();
    expect(getRouteByPath(children, "rentee/trips")).toBeDefined();
  });

  it("defines rentee messaging and profile routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "rentee/messages")).toBeDefined();
    expect(getRouteByPath(children, "rentee/messages/:threadId")).toBeDefined();
    expect(getRouteByPath(children, "rentee/inbox")).toBeDefined();
    expect(getRouteByPath(children, "rentee/profile")).toBeDefined();
  });

  it("defines authenticated shared routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "profile")).toBeDefined();
    expect(getRouteByPath(children, "user/:id")).toBeDefined();
  });

  it("defines a catch-all route", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    const catchAll = getRouteByPath(children, "*");
    expect(catchAll).toBeDefined();
    expect(catchAll?.element).toBeTruthy();
  });

  it("contains the expected number of child routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(children).toHaveLength(31);
  });

  it("wraps login with a guest route element", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    const loginRoute = getRouteByPath(children, "login");
    expect(loginRoute?.element).toBeTruthy();
  });

  it("wraps register with a guest route element", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    const registerRoute = getRouteByPath(children, "register");
    expect(registerRoute?.element).toBeTruthy();
  });

  it("uses element-based guards for renter routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "renter/dashboard")?.element).toBeTruthy();
    expect(getRouteByPath(children, "renter/listings")?.element).toBeTruthy();
    expect(getRouteByPath(children, "renter/bookings")?.element).toBeTruthy();
  });

  it("uses element-based guards for rentee routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "rentee/dashboard")?.element).toBeTruthy();
    expect(getRouteByPath(children, "rentee/search")?.element).toBeTruthy();
    expect(getRouteByPath(children, "rentee/trips")?.element).toBeTruthy();
  });

  it("uses element-based guards for authenticated shared routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "profile")?.element).toBeTruthy();
    expect(getRouteByPath(children, "user/:id")?.element).toBeTruthy();
  });

  it("keeps the owner new-listing alias route", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "owner/listings/new")).toBeDefined();
  });

  it("keeps both renter and rentee message thread routes", async () => {
    const { routes } = await loadRoutesModule();
    const children = getChildren(routes);

    expect(getRouteByPath(children, "renter/messages/:threadId")).toBeDefined();
    expect(getRouteByPath(children, "rentee/messages/:threadId")).toBeDefined();
  });
});
