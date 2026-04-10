import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Booking, Car, User } from "../types";
import { RenterBookings } from "./RenterBookings";

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  logoutFromBackendStorageMock,
  fetchOwnerBookingsMock,
  approveBookingRequestMock,
  rejectBookingRequestMock,
  fetchConversationsMock,
  getOrCreateConversationMock,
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
  fetchOwnerBookingsMock: vi.fn(),
  approveBookingRequestMock: vi.fn(),
  rejectBookingRequestMock: vi.fn(),
  fetchConversationsMock: vi.fn(),
  getOrCreateConversationMock: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccess,
    error: toastError,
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

vi.mock("gsap", () => ({
  gsap: {
    context: (callback: () => void) => {
      callback();
      return { revert: () => undefined };
    },
    fromTo: () => undefined,
  },
}));

vi.mock("../services/bookingService", async () => {
  const actual = await vi.importActual("../services/bookingService");
  return {
    ...actual,
    fetchOwnerBookings: fetchOwnerBookingsMock,
    approveBookingRequest: approveBookingRequestMock,
    rejectBookingRequest: rejectBookingRequestMock,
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

function seedOwnerBookingsSession() {
  const owner: User = {
    id: "owner_bookings_test",
    email: "owner-bookings@example.com",
    name: "Owner Booking Test",
    role: "renter",
    createdAt: "2026-03-22T10:00:00Z",
  };

  const car: Car = {
    id: "car_owner_bookings",
    ownerId: owner.id,
    ownerName: owner.name,
    make: "Honda",
    model: "CR-V",
    year: 2023,
    imageUrl: "https://example.com/crv-cover.jpg",
    imageUrls: [
      "https://example.com/crv-cover.jpg",
      "https://example.com/crv-side.jpg",
      "https://example.com/crv-rear.jpg",
    ],
    pricePerDay: 68,
    location: "Kensington, Calgary",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "hybrid",
    seats: 5,
    driverOption: "both",
    cargoVolumeL: 560,
    trunkDepthCm: 102,
    trunkWidthCm: 118,
    trunkHeightCm: 58,
    seatsFoldFlat: true,
    description: "Owner-side booking test vehicle.",
    available: true,
    features: ["Apple CarPlay", "Heated Seats"],
    createdAt: "2026-03-19T08:00:00Z",
  };

  const booking: Booking = {
    id: "booking_pending_owner_bookings",
    carId: car.id,
    renteeId: "rentee_booking_test",
    renteeName: "Alex Chen",
    renteeEmail: "alex@example.com",
    ownerId: owner.id,
    startDate: "2026-04-10",
    endDate: "2026-04-13",
    totalPrice: 272,
    status: "pending",
    message: "Can I confirm pickup for 9:30 AM?",
    createdAt: "2026-03-21T12:00:00Z",
    updatedAt: "2026-03-21T12:00:00Z",
  };

  fetchCurrentUserMock.mockResolvedValue(owner);

  return { owner, car, booking };
}

function seedBackendAuthToken() {
  localStorage.setItem("roadeo_auth_token", "owner-bookings-token");
}

function renderRenterBookingsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  const router = createMemoryRouter(
    [
      { path: "/renter/bookings", element: <RenterBookings /> },
      { path: "/renter/messages", element: <div>Messages</div> },
      { path: "/renter/messages/:threadId", element: <div>Renter thread</div> },
      { path: "/login", element: <div>Login</div> },
    ],
    { initialEntries: ["/renter/bookings"] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("RenterBookings", () => {
  beforeEach(() => {
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    logoutFromBackendStorageMock.mockReset();
    fetchOwnerBookingsMock.mockReset();
    approveBookingRequestMock.mockReset();
    rejectBookingRequestMock.mockReset();
    fetchConversationsMock.mockReset();
    getOrCreateConversationMock.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    localStorage.clear();
    sessionStorage.clear();
    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
    fetchOwnerBookingsMock.mockResolvedValue([]);
    fetchConversationsMock.mockResolvedValue([]);
    getOrCreateConversationMock.mockResolvedValue({
      id: "conversation_owner_bookings",
      participants: {
        renterId: "owner_bookings_test",
        renterName: "Owner Booking Test",
        renteeId: "rentee_booking_test",
        renteeName: "Alex Chen",
      },
      carId: "car_owner_bookings",
      carInfo: "Honda CR-V 2023",
      unreadCount: 2,
      updatedAt: "2026-03-24T09:00:00Z",
    });
  });

  it("approves a pending owner booking and persists the new status", async () => {
    const user = userEvent.setup();
    const { booking } = seedOwnerBookingsSession();
    const approvedBooking: Booking = {
      ...booking,
      status: "approved",
      updatedAt: "2026-03-25T10:00:00Z",
    };
    seedBackendAuthToken();
    fetchOwnerBookingsMock.mockResolvedValueOnce([booking]).mockResolvedValue([approvedBooking]);
    approveBookingRequestMock.mockResolvedValue(approvedBooking);
    renderRenterBookingsPage();

    await screen.findByRole("button", { name: "Pending (1)" }, { timeout: 3000 });
    await user.click(await screen.findByRole("button", { name: "Approve" }, { timeout: 3000 }));

    await waitFor(() => {
      expect(approveBookingRequestMock).toHaveBeenCalledWith(
        "booking_pending_owner_bookings",
      );
    });

    expect(toastSuccess).toHaveBeenCalledWith("Request approved");
    expect(screen.getByRole("button", { name: "Pending (0)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approved (1)" })).toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("uses backend conversation summaries for unread badges and opens canonical renter threads", async () => {
    const user = userEvent.setup();
    const { booking } = seedOwnerBookingsSession();
    seedBackendAuthToken();
    fetchOwnerBookingsMock.mockResolvedValue([booking]);

    fetchConversationsMock.mockResolvedValue([
      {
        id: "conversation_owner_bookings",
        participants: {
          renterId: "owner_bookings_test",
          renterName: "Owner Booking Test",
          renteeId: "rentee_booking_test",
          renteeName: "Alex Chen",
        },
        carId: "car_owner_bookings",
        carInfo: "Honda CR-V 2023",
        unreadCount: 2,
        updatedAt: "2026-03-24T09:00:00Z",
      },
    ]);

    renderRenterBookingsPage();

    expect(await screen.findByText(/2 unread/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Message rentee/i }));

    await waitFor(() => {
      expect(getOrCreateConversationMock).toHaveBeenCalledWith({
        carId: "car_owner_bookings",
        renterId: "owner_bookings_test",
        renteeId: "rentee_booking_test",
      });
    });

    expect(await screen.findByText("Renter thread")).toBeInTheDocument();
  });
});
