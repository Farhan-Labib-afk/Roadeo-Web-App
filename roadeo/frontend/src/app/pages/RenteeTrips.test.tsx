import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Booking, User } from "../types";
import { RenteeTrips } from "./RenteeTrips";

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  logoutFromBackendStorageMock,
  fetchRenteeBookingsMock,
  fetchConversationsMock,
  getOrCreateConversationMock,
  toastError,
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
  logoutFromBackendStorageMock: vi.fn(),
  fetchRenteeBookingsMock: vi.fn(),
  fetchConversationsMock: vi.fn(),
  getOrCreateConversationMock: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("gsap", () => ({
  gsap: {
    context: (callback: () => void) => {
      callback();
      return { revert: () => undefined };
    },
    from: () => undefined,
  },
}));

vi.mock("sonner", () => ({
  toast: {
    error: toastError,
    success: vi.fn(),
  },
}));

vi.mock("../services/authService", () => ({
  AuthServiceError: MockAuthServiceError,
  fetchCurrentUser: fetchCurrentUserMock,
  loginWithBackend: loginWithBackendMock,
  registerWithBackend: registerWithBackendMock,
  logoutFromBackendStorage: logoutFromBackendStorageMock,
  logoutFromBackend: vi.fn().mockResolvedValue(undefined),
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
    getOrCreateConversation: getOrCreateConversationMock,
  };
});

function seedRenteeTripsSession(): void {
  const user: User = {
    id: "rentee_trips_test",
    email: "rentee-trips@example.com",
    name: "Rentee Trips Test",
    role: "rentee",
    createdAt: "2026-03-22T10:00:00Z",
  };

  localStorage.setItem("roadeo_auth_token", "rentee-trips-token");
  fetchCurrentUserMock.mockResolvedValue(user);
}

function seedBackendAuthToken(): void {
  localStorage.setItem("roadeo_auth_token", "rentee-trips-token");
}

function buildBooking(overrides: Partial<Booking>): Booking {
  return {
    id: overrides.id ?? "booking_default",
    carId: overrides.carId ?? "car_default",
    renteeId: overrides.renteeId ?? "rentee_trips_test",
    renteeName: overrides.renteeName ?? "Rentee Trips Test",
    renteeEmail: overrides.renteeEmail ?? "rentee-trips@example.com",
    ownerId: overrides.ownerId ?? "owner_trips_test",
    startDate: overrides.startDate ?? "2026-04-10T09:00:00Z",
    endDate: overrides.endDate ?? "2026-04-12T18:00:00Z",
    totalPrice: overrides.totalPrice ?? 240,
    status: overrides.status ?? "pending",
    message: overrides.message,
    createdAt: overrides.createdAt ?? "2026-03-20T12:00:00Z",
    updatedAt: overrides.updatedAt ?? "2026-03-20T12:00:00Z",
    car:
      overrides.car ??
      ({
        id: overrides.carId ?? "car_default",
        ownerId: "owner_trips_test",
        ownerName: "Trips Owner",
        make: "Toyota",
        model: "Corolla",
        year: 2023,
        imageUrl: "https://example.com/default-car.jpg",
        imageUrls: ["https://example.com/default-car.jpg"],
        pricePerDay: 60,
        location: "Calgary",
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
        description: "Trip car",
        available: true,
        features: ["Bluetooth"],
        createdAt: "2026-03-01T08:00:00Z",
      }),
  };
}

function renderRenteeTripsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  const router = createMemoryRouter(
    [
      { path: "/rentee/trips", element: <RenteeTrips /> },
      { path: "/rentee/car/:id", element: <div>Car detail</div> },
      { path: "/rentee/messages", element: <div>Inbox</div> },
      { path: "/rentee/messages/:threadId", element: <div>Rentee thread</div> },
      { path: "/login", element: <div>Login</div> },
    ],
    { initialEntries: ["/rentee/trips?tab=upcoming"] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("RenteeTrips", () => {
  beforeEach(() => {
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    logoutFromBackendStorageMock.mockReset();
    fetchRenteeBookingsMock.mockReset();
    fetchConversationsMock.mockReset();
    getOrCreateConversationMock.mockReset();
    toastError.mockClear();
    localStorage.clear();
    sessionStorage.clear();
    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
    fetchConversationsMock.mockResolvedValue([]);
    getOrCreateConversationMock.mockResolvedValue({
      id: "conversation_rentee_trips",
      participants: {
        renterId: "owner_upcoming_trip",
        renterName: "Upcoming Owner",
        renteeId: "rentee_trips_test",
        renteeName: "Rentee Trips Test",
      },
      carId: "car_upcoming_trip",
      carInfo: "Honda Civic 2024",
      unreadCount: 2,
      updatedAt: "2026-03-24T09:00:00Z",
    });
  });

  it("renders backend upcoming trips while keeping tab selection unchanged", async () => {
    seedRenteeTripsSession();

    fetchRenteeBookingsMock.mockResolvedValue([
      buildBooking({
        id: "booking_pending_trip",
        status: "pending",
        carId: "car_pending_trip",
        car: {
          id: "car_pending_trip",
          ownerId: "owner_pending_trip",
          ownerName: "Pending Owner",
          make: "Toyota",
          model: "Corolla",
          year: 2023,
          imageUrl: "https://example.com/pending.jpg",
          imageUrls: ["https://example.com/pending.jpg"],
          pricePerDay: 58,
          location: "Kensington, Calgary",
          city: "Calgary",
          transmission: "automatic",
          fuelType: "hybrid",
          seats: 5,
          driverOption: "both",
          cargoVolumeL: 500,
          trunkDepthCm: 100,
          trunkWidthCm: 116,
          trunkHeightCm: 55,
          seatsFoldFlat: true,
          description: "Pending trip car",
          available: true,
          features: ["Bluetooth"],
          createdAt: "2026-03-01T08:00:00Z",
        },
      }),
      buildBooking({
        id: "booking_upcoming_trip",
        status: "approved",
        carId: "car_upcoming_trip",
        startDate: "2026-04-20T09:00:00Z",
        endDate: "2026-04-22T18:00:00Z",
        car: {
          id: "car_upcoming_trip",
          ownerId: "owner_upcoming_trip",
          ownerName: "Upcoming Owner",
          make: "Honda",
          model: "Civic",
          year: 2024,
          imageUrl: "https://example.com/upcoming.jpg",
          imageUrls: ["https://example.com/upcoming.jpg"],
          pricePerDay: 72,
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
          description: "Upcoming trip car",
          available: true,
          features: ["Apple CarPlay"],
          createdAt: "2026-03-01T08:00:00Z",
        },
      }),
    ]);

    renderRenteeTripsPage();

    expect(
      await screen.findByRole("heading", { name: "2024 Honda Civic" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Apr 20, 2026 - Apr 22, 2026")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "2023 Toyota Corolla" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Upcoming\s*\(1\)/i })).toBeInTheDocument();
  });

  it("derives unread counts from backend conversations and opens canonical rentee threads", async () => {
    const user = userEvent.setup();
    seedRenteeTripsSession();
    seedBackendAuthToken();

    fetchRenteeBookingsMock.mockResolvedValue([
      buildBooking({
        id: "booking_upcoming_trip",
        status: "approved",
        carId: "car_upcoming_trip",
        ownerId: "owner_upcoming_trip",
        startDate: "2026-04-20T09:00:00Z",
        endDate: "2026-04-22T18:00:00Z",
        car: {
          id: "car_upcoming_trip",
          ownerId: "owner_upcoming_trip",
          ownerName: "Upcoming Owner",
          make: "Honda",
          model: "Civic",
          year: 2024,
          imageUrl: "https://example.com/upcoming.jpg",
          imageUrls: ["https://example.com/upcoming.jpg"],
          pricePerDay: 72,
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
          description: "Upcoming trip car",
          available: true,
          features: ["Apple CarPlay"],
          createdAt: "2026-03-01T08:00:00Z",
        },
      }),
    ]);

    fetchConversationsMock.mockResolvedValue([
      {
        id: "conversation_rentee_trips",
        participants: {
          renterId: "owner_upcoming_trip",
          renterName: "Upcoming Owner",
          renteeId: "rentee_trips_test",
          renteeName: "Rentee Trips Test",
        },
        carId: "car_upcoming_trip",
        carInfo: "Honda Civic 2024",
        unreadCount: 2,
        updatedAt: "2026-03-24T09:00:00Z",
      },
    ]);

    renderRenteeTripsPage();

    expect(
      await screen.findByRole("heading", { name: "2024 Honda Civic" }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(fetchConversationsMock).toHaveBeenCalled();
    });

    expect(await screen.findByRole("link", { name: "Messages, 2 unread" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.queryByText("2 unread messages")).not.toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: /Message Owner/i })[0]);

    await waitFor(() => {
      expect(getOrCreateConversationMock).toHaveBeenCalledWith({
        carId: "car_upcoming_trip",
        renterId: "owner_upcoming_trip",
        renteeId: "rentee_trips_test",
      });
    });

    expect(await screen.findByText("Rentee thread")).toBeInTheDocument();
  });
});
