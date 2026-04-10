import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Booking, Car, Conversation, User } from "../types";
import { RenterDashboard } from "./RenterDashboard";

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
  fetchOwnerListingsMock,
  toastSuccess,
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
  fetchOwnerBookingsMock: vi.fn(),
  approveBookingRequestMock: vi.fn(),
  rejectBookingRequestMock: vi.fn(),
  fetchConversationsMock: vi.fn(),
  fetchOwnerListingsMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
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
  };
});

vi.mock("../services/listingService", async () => {
  const actual = await vi.importActual("../services/listingService");
  return {
    ...actual,
    fetchOwnerListings: fetchOwnerListingsMock,
  };
});

function seedRenterDashboardSession(): { owner: User; ownerCar: Car } {
  const owner: User = {
    id: "owner_dashboard_test",
    email: "owner-dashboard@example.com",
    name: "Owner Dashboard Test",
    role: "renter",
    createdAt: "2026-03-22T10:00:00Z",
  };

  const ownerCar: Car = {
    id: "car_dashboard_owner",
    ownerId: owner.id,
    ownerName: owner.name,
    make: "Mazda",
    model: "CX-5",
    year: 2024,
    imageUrl: "https://example.com/cx5.jpg",
    imageUrls: ["https://example.com/cx5.jpg"],
    pricePerDay: 78,
    location: "Beltline, Calgary",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "hybrid",
    seats: 5,
    driverOption: "both",
    cargoVolumeL: 550,
    trunkDepthCm: 105,
    trunkWidthCm: 120,
    trunkHeightCm: 58,
    seatsFoldFlat: true,
    description: "Owner dashboard listing",
    available: true,
    features: ["Backup Camera"],
    createdAt: "2026-03-10T08:00:00Z",
  };

  localStorage.setItem("roadeo_auth_token", "dashboard-token");
  fetchCurrentUserMock.mockResolvedValue(owner);

  return { owner, ownerCar };
}

function buildOwnerBooking(owner: User, car: Car, overrides: Partial<Booking>): Booking {
  return {
    id: overrides.id ?? "booking_owner_dashboard",
    carId: car.id,
    renteeId: overrides.renteeId ?? "rentee_dashboard_test",
    renteeName: overrides.renteeName ?? "Rentee Dashboard",
    renteeEmail: overrides.renteeEmail ?? "rentee-dashboard@example.com",
    ownerId: owner.id,
    startDate: overrides.startDate ?? "2026-04-10",
    endDate: overrides.endDate ?? "2026-04-12",
    totalPrice: overrides.totalPrice ?? 234,
    status: overrides.status ?? "pending",
    message: overrides.message,
    createdAt: overrides.createdAt ?? "2026-03-20T12:00:00Z",
    updatedAt: overrides.updatedAt ?? "2026-03-20T12:00:00Z",
    car,
  };
}

function seedBackendAuthToken(): void {
  localStorage.setItem("roadeo_auth_token", "dashboard-token");
}

function buildConversation(owner: User, car: Car, overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: overrides.id ?? "conversation_owner_dashboard",
    participants: overrides.participants ?? {
      renterId: owner.id,
      renterName: owner.name,
      renteeId: "rentee_dashboard_test",
      renteeName: "Rentee Dashboard",
    },
    carId: overrides.carId ?? car.id,
    carInfo: overrides.carInfo ?? `${car.make} ${car.model} ${car.year}`,
    lastMessage: overrides.lastMessage ?? {
      id: "message_owner_dashboard",
      conversationId: overrides.id ?? "conversation_owner_dashboard",
      senderId: "rentee_dashboard_test",
      senderName: "Rentee Dashboard",
      senderRole: "rentee",
      receiverId: owner.id,
      receiverName: owner.name,
      content: "Backend message from rentee",
      read: false,
      createdAt: "2026-03-24T09:00:00Z",
      carId: car.id,
    },
    unreadCount: overrides.unreadCount ?? 2,
    updatedAt: overrides.updatedAt ?? "2026-03-24T09:00:00Z",
  };
}

function renderRenterDashboardPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  const router = createMemoryRouter(
    [
      { path: "/renter/dashboard", element: <RenterDashboard /> },
      { path: "/renter/bookings", element: <div>Bookings</div> },
      { path: "/renter/messages/:threadId", element: <div>Renter thread</div> },
      { path: "/login", element: <div>Login</div> },
      { path: "/profile", element: <div>Profile</div> },
    ],
    { initialEntries: ["/renter/dashboard"] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("RenterDashboard", () => {
  beforeEach(() => {
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    logoutFromBackendStorageMock.mockReset();
    fetchOwnerBookingsMock.mockReset();
    approveBookingRequestMock.mockReset();
    rejectBookingRequestMock.mockReset();
    fetchConversationsMock.mockReset();
    fetchOwnerListingsMock.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    localStorage.clear();
    sessionStorage.clear();
    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
    fetchOwnerListingsMock.mockResolvedValue([]);
    fetchConversationsMock.mockResolvedValue([]);
  });

  it("derives pending and upcoming owner sections from backend bookings", async () => {
    const { owner, ownerCar } = seedRenterDashboardSession();

    fetchOwnerBookingsMock.mockResolvedValue([
      buildOwnerBooking(owner, ownerCar, {
        id: "booking_pending_dashboard",
        status: "pending",
        renteeName: "Pending Guest",
      }),
      buildOwnerBooking(owner, ownerCar, {
        id: "booking_approved_dashboard",
        status: "approved",
        renteeName: "Approved Guest",
        startDate: "2026-04-18",
        endDate: "2026-04-20",
      }),
    ]);
    fetchOwnerListingsMock.mockResolvedValue([ownerCar]);

    renderRenterDashboardPage();

    expect(await screen.findByText("Pending Guest")).toBeInTheDocument();
    expect(screen.getByText("Upcoming bookings")).toBeInTheDocument();
    expect(screen.getAllByText("Mazda CX-5 2024").length).toBeGreaterThan(0);
  });

  it("moves an approved request from pending to upcoming through the shared owner booking cache", async () => {
    const user = userEvent.setup();
    const { owner, ownerCar } = seedRenterDashboardSession();
    seedBackendAuthToken();

    const pendingBooking = buildOwnerBooking(owner, ownerCar, {
      id: "booking_sync_dashboard",
      status: "pending",
      renteeName: "Sync Guest",
      startDate: "2026-04-18",
      endDate: "2026-04-20",
    });
    const approvedBooking: Booking = {
      ...pendingBooking,
      status: "approved",
      updatedAt: "2026-03-25T10:00:00Z",
    };

    fetchOwnerBookingsMock.mockResolvedValueOnce([pendingBooking]).mockResolvedValue([approvedBooking]);
    fetchOwnerListingsMock.mockResolvedValue([ownerCar]);
    approveBookingRequestMock.mockResolvedValue(approvedBooking);

    renderRenterDashboardPage();

    expect(await screen.findByText("Sync Guest")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(approveBookingRequestMock).toHaveBeenCalledWith("booking_sync_dashboard");
    });

    await waitFor(() => {
      expect(screen.getByText("No pending requests right now.")).toBeInTheDocument();
      expect(screen.getByText("Apr 18 - Apr 20")).toBeInTheDocument();
    });
  });

  it("loads unread summaries from backend conversations and opens canonical renter threads", async () => {
    const user = userEvent.setup();
    const { owner, ownerCar } = seedRenterDashboardSession();
    seedBackendAuthToken();

    fetchOwnerBookingsMock.mockResolvedValue([]);
    fetchOwnerListingsMock.mockResolvedValue([ownerCar]);
    fetchConversationsMock.mockResolvedValue([buildConversation(owner, ownerCar)]);

    renderRenterDashboardPage();

    expect(await screen.findByText("Rentee Dashboard")).toBeInTheDocument();
    expect(screen.getByText("2 unread")).toBeInTheDocument();
    expect(screen.getByText("Backend message from rentee")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: /Open thread/i }));

    await waitFor(() => {
      expect(fetchConversationsMock).toHaveBeenCalled();
    });

    expect(await screen.findByText("Renter thread")).toBeInTheDocument();
  });

  it("uses the owner-side default rejection reason for dashboard declines", async () => {
    const user = userEvent.setup();
    const { owner, ownerCar } = seedRenterDashboardSession();
    seedBackendAuthToken();

    const pendingBooking = buildOwnerBooking(owner, ownerCar, {
      message: "Can I pick up at 9:30 AM?",
    });

    fetchOwnerBookingsMock.mockResolvedValue([pendingBooking]);
    fetchOwnerListingsMock.mockResolvedValue([ownerCar]);
    rejectBookingRequestMock.mockResolvedValue({
      ...pendingBooking,
      status: "rejected",
      message: "Request declined by owner",
      updatedAt: "2026-03-26T10:00:00Z",
    });

    renderRenterDashboardPage();

    await screen.findByText("Rentee Dashboard");
    await user.click(screen.getByRole("button", { name: "Decline" }));

    await waitFor(() => {
      expect(rejectBookingRequestMock).toHaveBeenCalledWith(
        "booking_owner_dashboard",
        "Request declined by owner",
      );
    });

    expect(toastSuccess).toHaveBeenCalledWith("Request declined");
  });
});
