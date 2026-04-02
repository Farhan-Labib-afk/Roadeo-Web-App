import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Booking, Car, Conversation, User } from "../types";
import { RenteeDashboard } from "./RenteeDashboard";

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  fetchRenteeBookingsMock,
  fetchConversationsMock,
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
  fetchRenteeBookingsMock: vi.fn(),
  fetchConversationsMock: vi.fn(),
}));

vi.mock("gsap", () => ({
  gsap: {
    registerPlugin: () => undefined,
    context: (callback: () => void) => {
      callback();
      return { revert: () => undefined };
    },
    from: () => undefined,
  },
}));

vi.mock("gsap/ScrollTrigger", () => ({
  ScrollTrigger: {
    refresh: () => undefined,
  },
}));

vi.mock("../services/bookingService", async () => {
  const actual = await vi.importActual("../services/bookingService");
  return {
    ...actual,
    fetchRenteeBookings: fetchRenteeBookingsMock,
  };
});

vi.mock("../services/messagingService", async () => {
  const actual = await vi.importActual("../services/messagingService");
  return {
    ...actual,
    fetchConversations: fetchConversationsMock,
  };
});

vi.mock("../services/authService", () => ({
  AuthServiceError: MockAuthServiceError,
  fetchCurrentUser: fetchCurrentUserMock,
  loginWithBackend: loginWithBackendMock,
  registerWithBackend: registerWithBackendMock,
  logoutFromBackend: vi.fn().mockResolvedValue(undefined),
}));

function seedRenteeDashboardSession(): { user: User; featuredCar: Car } {
  const user: User = {
    id: "rentee_dashboard_test",
    email: "rentee-dashboard@example.com",
    name: "Rentee Dashboard Test",
    role: "rentee",
    createdAt: "2026-03-22T10:00:00Z",
  };

  const featuredCar: Car = {
    id: "car_featured_dashboard",
    ownerId: "owner_featured_dashboard",
    ownerName: "Featured Owner",
    make: "Toyota",
    model: "Camry",
    year: 2024,
    imageUrl: "https://example.com/camry.jpg",
    imageUrls: ["https://example.com/camry.jpg"],
    pricePerDay: 69,
    location: "Downtown Calgary",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "hybrid",
    seats: 5,
    driverOption: "both",
    cargoVolumeL: 520,
    trunkDepthCm: 102,
    trunkWidthCm: 118,
    trunkHeightCm: 58,
    seatsFoldFlat: true,
    description: "Featured dashboard car",
    available: true,
    features: ["Apple CarPlay"],
    createdAt: "2026-03-10T08:00:00Z",
  };

  localStorage.setItem("roadeo_cars", JSON.stringify([featuredCar]));
  localStorage.setItem("roadeo_messages", JSON.stringify([]));
  localStorage.setItem("roadeo_auth_token", "rentee-dashboard-token");
  fetchCurrentUserMock.mockResolvedValue(user);

  return { user, featuredCar };
}

function buildRenteeBooking(overrides: Partial<Booking>): Booking {
  return {
    id: overrides.id ?? "booking_rentee_dashboard",
    carId: overrides.carId ?? "car_featured_dashboard",
    renteeId: overrides.renteeId ?? "rentee_dashboard_test",
    renteeName: overrides.renteeName ?? "Rentee Dashboard Test",
    renteeEmail: overrides.renteeEmail ?? "rentee-dashboard@example.com",
    ownerId: overrides.ownerId ?? "owner_featured_dashboard",
    startDate: overrides.startDate ?? "2026-04-10T09:00:00Z",
    endDate: overrides.endDate ?? "2026-04-12T18:00:00Z",
    totalPrice: overrides.totalPrice ?? 210,
    status: overrides.status ?? "pending",
    message: overrides.message,
    createdAt: overrides.createdAt ?? "2026-03-20T12:00:00Z",
    updatedAt: overrides.updatedAt ?? "2026-03-20T12:00:00Z",
  };
}

function buildConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: overrides.id ?? "conversation_rentee_dashboard",
    participants: overrides.participants ?? {
      renterId: "owner_featured_dashboard",
      renterName: "Featured Owner",
      renteeId: "rentee_dashboard_test",
      renteeName: "Rentee Dashboard Test",
    },
    carId: overrides.carId ?? "car_featured_dashboard",
    carInfo: overrides.carInfo ?? "Toyota Camry 2024",
    lastMessage: overrides.lastMessage,
    unreadCount: overrides.unreadCount ?? 2,
    updatedAt: overrides.updatedAt ?? "2026-03-24T09:00:00Z",
  };
}

function renderRenteeDashboardPage() {
  const router = createMemoryRouter(
    [
      { path: "/rentee/dashboard", element: <RenteeDashboard /> },
      { path: "/rentee/trips", element: <div>Trips</div> },
      { path: "/rentee/inbox", element: <div>Inbox</div> },
      { path: "/login", element: <div>Login</div> },
    ],
    { initialEntries: ["/rentee/dashboard"] },
  );

  return render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

describe("RenteeDashboard", () => {
  beforeEach(() => {
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    fetchRenteeBookingsMock.mockReset();
    fetchConversationsMock.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
    fetchConversationsMock.mockResolvedValue([]);
  });

  it("derives pending count and next-ride copy from backend bookings", async () => {
    seedRenteeDashboardSession();

    fetchRenteeBookingsMock.mockResolvedValue([
      buildRenteeBooking({
        id: "booking_pending_dashboard",
        status: "pending",
      }),
      buildRenteeBooking({
        id: "booking_approved_dashboard",
        status: "approved",
        startDate: "2026-04-18T09:00:00Z",
        endDate: "2026-04-20T18:00:00Z",
      }),
    ]);

    renderRenteeDashboardPage();

    expect(await screen.findByText("Pending Requests")).toBeInTheDocument();
    expect(screen.getByText("Next Ride")).toBeInTheDocument();
    await waitFor(() => {
      const nextRideCard = screen.getByRole("link", { name: /Next Ride/i });
      expect(within(nextRideCard).getByText("Next pickup Apr 18 - Apr 20")).toBeInTheDocument();
    });
  });

  it("derives unread messaging notifications from backend conversation summaries", async () => {
    const user = userEvent.setup();
    seedRenteeDashboardSession();

    fetchRenteeBookingsMock.mockResolvedValue([]);
    fetchConversationsMock.mockResolvedValue([
      buildConversation({ unreadCount: 2 }),
    ]);

    renderRenteeDashboardPage();

    expect(await screen.findByText("Pending Requests")).toBeInTheDocument();

    await waitFor(() => {
      expect(fetchConversationsMock).toHaveBeenCalled();
    });

    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(await screen.findByText("2 unread messages")).toBeInTheDocument();
  });
});
