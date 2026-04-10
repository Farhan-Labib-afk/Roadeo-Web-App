import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Conversation, Message, User } from "../types";
import { CarDetails } from "./CarDetails";

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  logoutFromBackendStorageMock,
  fetchInventoryCarDetailMock,
  fetchOwnerListingDetailMock,
  updateOwnerListingMock,
  createBookingRequestMock,
  fetchConversationsMock,
  getOrCreateConversationMock,
  fetchConversationMessagesMock,
  sendConversationMessageMock,
  toastSuccess,
  toastError,
  fetchMeMock,
} =
  vi.hoisted(() => ({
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
    fetchInventoryCarDetailMock: vi.fn(),
    fetchOwnerListingDetailMock: vi.fn(),
    updateOwnerListingMock: vi.fn(),
    createBookingRequestMock: vi.fn(),
    fetchConversationsMock: vi.fn(),
    getOrCreateConversationMock: vi.fn(),
    fetchConversationMessagesMock: vi.fn(),
    sendConversationMessageMock: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    fetchMeMock: vi.fn(),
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
    from: () => undefined,
    fromTo: () => undefined,
    to: () => undefined,
    set: () => undefined,
  },
}));

vi.mock("../services/bookingService", async () => {
  const actual = await vi.importActual("../services/bookingService");
  return {
    ...actual,
    createBookingRequest: createBookingRequestMock,
  };
});

vi.mock("../services/carInventoryService", async () => {
  const actual = await vi.importActual("../services/carInventoryService");
  return {
    ...actual,
    fetchInventoryCarDetail: fetchInventoryCarDetailMock,
  };
});

vi.mock("../services/listingService", async () => {
  const actual = await vi.importActual("../services/listingService");
  return {
    ...actual,
    fetchOwnerListingDetail: fetchOwnerListingDetailMock,
    updateOwnerListing: updateOwnerListingMock,
  };
});

vi.mock("../services/messagingService", async () => {
  const actual = await vi.importActual("../services/messagingService");
  return {
    ...actual,
    fetchConversations: fetchConversationsMock,
    getOrCreateConversation: getOrCreateConversationMock,
    fetchConversationMessages: fetchConversationMessagesMock,
    sendConversationMessage: sendConversationMessageMock,
  };
});

vi.mock("../services/profileService", async () => {
  const actual = await vi.importActual("../services/profileService");
  return {
    ...actual,
    fetchMe: fetchMeMock,
  };
});

function seedRenteeSession(): void {
  const user: User = {
    id: "rentee_detail_test",
    email: "detail-rentee@example.com",
    name: "Detail Rentee",
    role: "rentee",
    createdAt: "2026-03-22T10:00:00Z",
  };

  localStorage.setItem("roadeo_auth_token", "detail-token");
  fetchCurrentUserMock.mockResolvedValue(user);
}

function seedOwnerSession(): void {
  const user: User = {
    id: "owner_detail_test",
    email: "owner-detail@example.com",
    name: "Owner Detail",
    role: "renter",
    createdAt: "2026-03-22T10:00:00Z",
  };

  localStorage.setItem("roadeo_auth_token", "detail-token");
  fetchCurrentUserMock.mockResolvedValue(user);
}

function seedBackendAuthToken(): void {
  localStorage.setItem("roadeo_auth_token", "detail-token");
}

function buildConversation(overrides: Partial<Conversation> = {}): Conversation {
  const lastMessage: Message = {
    id: "message_detail_1",
    conversationId: overrides.id ?? "conversation_detail_backend",
    senderId: "rentee_detail_test",
    senderName: "Detail Rentee",
    senderRole: "rentee",
    receiverId: "owner_detail_test",
    receiverName: "Owner Detail",
    content: "Hello from backend",
    read: false,
    createdAt: "2026-03-24T09:00:00Z",
  };

  return {
    id: overrides.id ?? "conversation_detail_backend",
    participants: overrides.participants ?? {
      renterId: "owner_detail_test",
      renterName: "Owner Detail",
      renteeId: "rentee_detail_test",
      renteeName: "Detail Rentee",
    },
    carId: overrides.carId ?? "car_detail_test",
    carInfo: overrides.carInfo ?? "2024 Honda Civic",
    lastMessage: overrides.lastMessage ?? lastMessage,
    unreadCount: overrides.unreadCount ?? 0,
    updatedAt: overrides.updatedAt ?? "2026-03-24T09:00:00Z",
  };
}

function buildMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: overrides.id ?? "message_detail_backend",
    conversationId: overrides.conversationId ?? "conversation_detail_backend",
    senderId: overrides.senderId ?? "rentee_detail_test",
    senderName: overrides.senderName ?? "Detail Rentee",
    senderRole: overrides.senderRole ?? "rentee",
    receiverId: overrides.receiverId ?? "owner_detail_test",
    receiverName: overrides.receiverName ?? "Owner Detail",
    content: overrides.content ?? "Trip details from backend",
    bookingId: overrides.bookingId,
    carId: overrides.carId ?? "car_detail_test",
    read: overrides.read ?? false,
    createdAt: overrides.createdAt ?? "2026-03-24T09:00:00Z",
  };
}

function renderCarDetailsPage(initialEntries: string[] = ["/rentee/car/car_detail_test?from=2026-04-10&to=2026-04-12"]) {
  const router = createMemoryRouter(
    [
      { path: "/rentee/car/:id", element: <CarDetails /> },
      { path: "/renter/car/:id", element: <CarDetails /> },
      { path: "/rentee/trips", element: <div>Trips</div> },
      { path: "/rentee/messages/:threadId", element: <div>Rentee thread</div> },
      { path: "/renter/messages", element: <div>Renter inbox</div> },
      { path: "/renter/messages/:threadId", element: <div>Renter thread</div> },
      { path: "/login", element: <div>Login</div> },
    ],
    { initialEntries },
  );

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("CarDetails", () => {
  beforeEach(() => {
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    logoutFromBackendStorageMock.mockReset();
    fetchInventoryCarDetailMock.mockReset();
    fetchOwnerListingDetailMock.mockReset();
    updateOwnerListingMock.mockReset();
    createBookingRequestMock.mockReset();
    fetchConversationsMock.mockReset();
    getOrCreateConversationMock.mockReset();
    fetchConversationMessagesMock.mockReset();
    sendConversationMessageMock.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    fetchMeMock.mockReset();
    fetchMeMock.mockResolvedValue({
      id: "rentee_detail_test",
      name: "Detail Rentee",
      email: "detail-rentee@example.com",
      role: "rentee",
      createdAt: "2026-03-22T10:00:00Z",
      location: "Calgary, AB",
      verification: {
        emailVerified: true,
        phoneVerified: false,
        idVerified: false,
        studentVerified: false,
        studentEmail: null,
      },
    });
    localStorage.clear();
    sessionStorage.clear();
    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
    fetchConversationsMock.mockResolvedValue([]);
    getOrCreateConversationMock.mockResolvedValue(buildConversation());
    fetchConversationMessagesMock.mockResolvedValue({
      messages: [],
      pagination: { total: 0, limit: 1, offset: 0 },
    });
    sendConversationMessageMock.mockResolvedValue(buildMessage());

    fetchInventoryCarDetailMock.mockResolvedValue({
      car: {
        id: "car_detail_test",
        ownerId: "owner_detail_test",
        ownerName: "Owner Detail",
        make: "Honda",
        model: "Civic",
        year: 2024,
        imageUrl: "https://example.com/civic-cover.jpg",
        imageUrls: ["https://example.com/civic-cover.jpg"],
        pricePerDay: 75,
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
        description: "Backend detail car for testing.",
        available: true,
        features: ["Apple CarPlay", "Heated seats"],
        createdAt: "2026-03-20T08:00:00Z",
      },
      owner: {
        id: "owner_detail_test",
        name: "Owner Detail",
      },
      traits: {
        includedKmPerDay: 200,
        maxTravelZone: "province",
        driverAvailable: true,
        rating: 4.8,
        reviewCount: 18,
        carType: "sedan",
        zoneBadge: "Within province",
        badges: ["200 km/day included", "Driver available"],
      },
      cargoPresets: ["carry_on_2"],
      bookedDateRanges: [
        {
          startDate: "2026-04-14T00:00:00Z",
          endDate: "2026-04-16T00:00:00Z",
        },
      ],
    });

    fetchOwnerListingDetailMock.mockResolvedValue({
      id: "car_detail_test",
      ownerId: "owner_detail_test",
      ownerName: "Owner Detail",
      make: "Honda",
      model: "Civic",
      year: 2024,
      imageUrl: "https://example.com/civic-cover.jpg",
      imageUrls: ["https://example.com/civic-cover.jpg"],
      pricePerDay: 75,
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
      description: "Backend detail car for testing.",
      available: true,
      features: ["Apple CarPlay", "Heated seats"],
      createdAt: "2026-03-20T08:00:00Z",
    });
  });

  it("loads backend inventory detail and shows the availability note for booked dates", async () => {
    seedRenteeSession();
    renderCarDetailsPage();

    await screen.findByText("2024 Honda Civic");

    await waitFor(() => {
      expect(fetchInventoryCarDetailMock).toHaveBeenCalled();
    });

    expect(
      screen.getByText(
        /Approved bookings are blocked on the calendar and refreshed from backend availability data\./i,
      ),
    ).toBeInTheDocument();

    expect(screen.getAllByRole("button", { name: /Request Booking/i }).length).toBeGreaterThan(0);
  });

  it("sends date-only booking dates and separates saved total from estimates", async () => {
    const user = userEvent.setup();
    seedRenteeSession();
    seedBackendAuthToken();
    createBookingRequestMock.mockResolvedValue({
      id: "booking_created",
      status: "pending",
      carId: "car_detail_test",
      startDate: "2026-04-10",
      endDate: "2026-04-12",
      totalPrice: 150,
    });

    renderCarDetailsPage([
      "/rentee/car/car_detail_test?from=2026-04-10&to=2026-04-12&driver=with&dailyKm=260",
    ]);

    await screen.findByText("2024 Honda Civic");
    expect(screen.getByText("Saved booking total")).toBeInTheDocument();
    expect(screen.getByText("Optional driver estimate")).toBeInTheDocument();
    expect(screen.getByText("Planning estimate")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: /Request Booking/i })[0]);

    await waitFor(() => {
      expect(createBookingRequestMock).toHaveBeenCalledWith(
        {
          carId: "car_detail_test",
          startDate: "2026-04-10",
          endDate: "2026-04-12",
          message: undefined,
        },
        {
          token: "detail-token",
        },
      );
    });
  });

  it("creates or reuses a backend conversation and sends the intro message when the thread is empty", async () => {
    const user = userEvent.setup();
    seedRenteeSession();
    seedBackendAuthToken();
    renderCarDetailsPage();

    await screen.findByText("2024 Honda Civic");
    await user.click(screen.getAllByRole("button", { name: /Message Owner/i })[0]);

    await waitFor(() => {
      expect(getOrCreateConversationMock).toHaveBeenCalled();
    });

    expect(fetchConversationMessagesMock).toHaveBeenCalledWith("conversation_detail_backend", {
      limit: 1,
      offset: 0,
    });
    expect(sendConversationMessageMock).toHaveBeenCalled();
    expect(await screen.findByText("Rentee thread")).toBeInTheDocument();
  });

  it("does not resend the intro message when the backend thread already has messages", async () => {
    const user = userEvent.setup();
    seedRenteeSession();
    seedBackendAuthToken();
    fetchConversationMessagesMock.mockResolvedValue({
      messages: [buildMessage()],
      pagination: { total: 1, limit: 1, offset: 0 },
    });

    renderCarDetailsPage();

    await screen.findByText("2024 Honda Civic");
    await user.click(screen.getAllByRole("button", { name: /Message Owner/i })[0]);

    await waitFor(() => {
      expect(getOrCreateConversationMock).toHaveBeenCalled();
    });

    expect(sendConversationMessageMock).not.toHaveBeenCalled();
    expect(await screen.findByText("Rentee thread")).toBeInTheDocument();
  });

  it("uses backend conversation summaries for the owner preview inbox entry point", async () => {
    const user = userEvent.setup();
    seedOwnerSession();
    seedBackendAuthToken();
    fetchConversationsMock.mockResolvedValue([
      buildConversation({
        id: "conversation_owner_preview",
        participants: {
          renterId: "owner_detail_test",
          renterName: "Owner Detail",
          renteeId: "rentee_preview_test",
          renteeName: "Preview Rentee",
        },
      }),
    ]);

    renderCarDetailsPage(["/renter/car/car_detail_test"]);

    await screen.findByText("2024 Honda Civic");
    await user.click(screen.getAllByRole("button", { name: /Open messages/i })[0]);

    await waitFor(() => {
      expect(fetchConversationsMock).toHaveBeenCalled();
    });

    expect(await screen.findByText("Renter thread")).toBeInTheDocument();
  });
});
