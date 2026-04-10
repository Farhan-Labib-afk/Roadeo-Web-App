import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../context/authShared";
import type { AuthContextType } from "../context/authShared";
import { AdminDashboard } from "./AdminDashboard";

const {
  fetchAdminOverviewMock,
  fetchAdminUsersMock,
  fetchAdminListingsMock,
  fetchAdminBookingsMock,
  updateAdminUserAccountMock,
  updateAdminUserVerificationMock,
  updateAdminListingModerationMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  fetchAdminOverviewMock: vi.fn(),
  fetchAdminUsersMock: vi.fn(),
  fetchAdminListingsMock: vi.fn(),
  fetchAdminBookingsMock: vi.fn(),
  updateAdminUserAccountMock: vi.fn(),
  updateAdminUserVerificationMock: vi.fn(),
  updateAdminListingModerationMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("gsap", () => ({
  gsap: {
    context: (cb: () => void) => {
      cb();
      return { revert: () => undefined };
    },
    fromTo: () => undefined,
  },
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccess,
    error: toastError,
  },
}));

vi.mock("../services/adminService", () => ({
  AdminServiceError: class AdminServiceError extends Error {},
  fetchAdminOverview: fetchAdminOverviewMock,
  fetchAdminUsers: fetchAdminUsersMock,
  fetchAdminListings: fetchAdminListingsMock,
  fetchAdminBookings: fetchAdminBookingsMock,
  updateAdminUserAccount: updateAdminUserAccountMock,
  updateAdminUserVerification: updateAdminUserVerificationMock,
  updateAdminListingModeration: updateAdminListingModerationMock,
}));

function buildAuth(): AuthContextType {
  return {
    user: {
      id: "admin_1",
      email: "admin@roadeo.ca",
      name: "Platform Admin",
      role: "admin",
      createdAt: "2026-01-01T00:00:00Z",
    },
    isAuthenticated: true,
    isAuthReady: true,
    login: async () => ({ success: true }),
    register: async () => ({ success: true }),
    logout: vi.fn(),
    syncUserFromStorage: vi.fn(),
  };
}

function renderAdminDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const router = createMemoryRouter(
    [
      { path: "/admin/dashboard", element: <AdminDashboard /> },
      { path: "/login", element: <div>Login Page</div> },
      { path: "/renter/dashboard", element: <div>Renter Dashboard</div> },
      { path: "/rentee/dashboard", element: <div>Rentee Dashboard</div> },
      { path: "/user/:id", element: <div>Public Profile</div> },
    ],
    { initialEntries: ["/admin/dashboard"] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={buildAuth()}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe("AdminDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetchAdminOverviewMock.mockResolvedValue({
      metrics: {
        totalUsers: 12,
        activeRenters: 5,
        activeRentees: 6,
        suspendedUsers: 1,
        approvedListings: 9,
        reviewListings: 2,
        hiddenListings: 1,
        featuredListings: 2,
        pendingBookings: 3,
        approvedBookings: 4,
        completedBookings: 8,
      },
      alerts: [{ id: "review", severity: "warning", title: "Listings waiting", copy: "Review queue active", count: 2 }],
      recentActivity: [{ id: "user_1", kind: "user", title: "Owner One joined", copy: "renter account created", createdAt: "2026-04-10T10:00:00Z" }],
    });

    fetchAdminUsersMock.mockResolvedValue([
      {
        id: "user_1",
        email: "owner@example.com",
        name: "Owner One",
        role: "renter",
        createdAt: "2026-04-01T10:00:00Z",
        accountStatus: "active",
        accountStatusReason: "",
        location: "Calgary, AB",
        verification: {
          emailVerified: true,
          phoneVerified: false,
          idVerified: false,
          studentVerified: false,
        },
        ratingAvg: 4.8,
        ratingCount: 3,
        stats: {
          listingCount: 2,
          liveListingCount: 1,
          pendingRequests: 1,
          completedTrips: 0,
        },
      },
    ]);

    fetchAdminListingsMock.mockResolvedValue([
      {
        car: {
          id: "car_1",
          ownerId: "user_1",
          ownerName: "Owner One",
          make: "Toyota",
          model: "RAV4",
          year: 2024,
          imageUrl: "https://example.com/car.jpg",
          imageUrls: ["https://example.com/car.jpg"],
          pricePerDay: 80,
          location: "Calgary",
          city: "Calgary",
          transmission: "automatic",
          fuelType: "hybrid",
          seats: 5,
          cargoVolumeL: 560,
          trunkDepthCm: 100,
          trunkWidthCm: 110,
          trunkHeightCm: 55,
          seatsFoldFlat: true,
          description: "SUV",
          available: true,
          features: [],
          createdAt: "2026-04-01T10:00:00Z",
          adminStatus: "review",
          adminStatusReason: "Needs review",
          featuredByAdmin: false,
        },
        owner: {
          id: "user_1",
          name: "Owner One",
          email: "owner@example.com",
          accountStatus: "active",
          memberSince: "2026-04-01T10:00:00Z",
        },
        moderation: {
          adminStatus: "review",
          adminStatusReason: "Needs review",
          featuredByAdmin: false,
        },
        stats: {
          pendingRequests: 1,
          upcomingApprovedTrips: 0,
        },
      },
    ]);

    fetchAdminBookingsMock.mockResolvedValue([
      {
        id: "booking_1",
        status: "pending",
        startDate: "2026-05-01",
        endDate: "2026-05-03",
        totalPrice: 160,
        createdAt: "2026-04-10T10:00:00Z",
        updatedAt: "2026-04-10T10:00:00Z",
        car: {
          id: "car_1",
          title: "Toyota RAV4 2024",
          location: "Calgary",
          adminStatus: "review",
          featuredByAdmin: false,
        },
        owner: {
          id: "user_1",
          name: "Owner One",
          accountStatus: "active",
        },
        rentee: {
          id: "user_2",
          name: "Alex Chen",
          email: "alex@example.com",
        },
      },
    ]);
  });

  it("renders the admin workspace with users and moderation queues", async () => {
    renderAdminDashboard();

    expect(await screen.findByText("Keep users trusted, listings safe, and trips moving.")).toBeInTheDocument();
    expect(screen.getByText("User operations")).toBeInTheDocument();
    expect((await screen.findAllByText("Owner One")).length).toBeGreaterThan(0);
    expect(screen.getByText("Listing review and featuring")).toBeInTheDocument();
    expect((await screen.findAllByText("Toyota RAV4 2024")).length).toBeGreaterThan(0);
  });

  it("suspends a user from the admin controls", async () => {
    const user = userEvent.setup();
    updateAdminUserAccountMock.mockResolvedValue(undefined);
    renderAdminDashboard();

    await screen.findByText("Owner One");
    await user.type(screen.getByPlaceholderText("Why is this account suspended or reactivated?"), "Unsafe behavior");
    await user.click(screen.getByRole("button", { name: "Suspend" }));

    await waitFor(() => {
      expect(updateAdminUserAccountMock).toHaveBeenCalledWith("user_1", {
        accountStatus: "suspended",
        reason: "Unsafe behavior",
      });
    });
    expect(toastSuccess).toHaveBeenCalledWith("Account suspended");
  });
});
