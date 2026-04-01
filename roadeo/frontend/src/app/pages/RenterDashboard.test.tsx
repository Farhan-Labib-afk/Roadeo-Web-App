import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Booking, Car, Conversation, User } from "../types";
import { RenterDashboard } from "./RenterDashboard";

const {
  fetchOwnerBookingsMock,
  approveBookingRequestMock,
  rejectBookingRequestMock,
  fetchConversationsMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  fetchOwnerBookingsMock: vi.fn(),
  approveBookingRequestMock: vi.fn(),
  rejectBookingRequestMock: vi.fn(),
  fetchConversationsMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccess,
    error: toastError,
  },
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

  localStorage.setItem("roadeo_user", JSON.stringify(owner));
  localStorage.setItem("roadeo_users", JSON.stringify([owner]));
  localStorage.setItem("roadeo_cars", JSON.stringify([ownerCar]));
  localStorage.setItem("roadeo_bookings", JSON.stringify([]));
  localStorage.setItem("roadeo_messages", JSON.stringify([]));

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
    startDate: overrides.startDate ?? "2026-04-10T09:00:00Z",
    endDate: overrides.endDate ?? "2026-04-12T18:00:00Z",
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
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

describe("RenterDashboard", () => {
  beforeEach(() => {
    fetchOwnerBookingsMock.mockReset();
    approveBookingRequestMock.mockReset();
    rejectBookingRequestMock.mockReset();
    fetchConversationsMock.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    localStorage.clear();
    sessionStorage.clear();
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
        startDate: "2026-04-18T09:00:00Z",
        endDate: "2026-04-20T18:00:00Z",
      }),
    ]);

    renderRenterDashboardPage();

    expect(await screen.findByText("Pending Guest")).toBeInTheDocument();
    expect(screen.getByText("Upcoming bookings")).toBeInTheDocument();
    expect(screen.getAllByText("Mazda CX-5 2024").length).toBeGreaterThan(0);
  });

  it("loads unread summaries from backend conversations and opens canonical renter threads", async () => {
    const user = userEvent.setup();
    const { owner, ownerCar } = seedRenterDashboardSession();
    seedBackendAuthToken();

    fetchOwnerBookingsMock.mockResolvedValue([]);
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
});
