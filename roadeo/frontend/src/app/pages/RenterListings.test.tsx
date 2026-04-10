import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Booking, Car, Conversation, User } from "../types";
import type { ArchivedCar } from "../services/listingService";
import { RenterListings } from "./RenterListings";

// ─── Hoisted mocks ────────────────────────────────────────────────────────────

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  fetchOwnerListingsMock,
  fetchArchivedOwnerListingsMock,
  fetchOwnerBookingsMock,
  deleteOwnerListingMock,
  restoreOwnerListingMock,
  updateOwnerListingMock,
  fetchConversationsMock,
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
  fetchOwnerListingsMock: vi.fn(),
  fetchArchivedOwnerListingsMock: vi.fn(),
  fetchOwnerBookingsMock: vi.fn(),
  deleteOwnerListingMock: vi.fn(),
  restoreOwnerListingMock: vi.fn(),
  updateOwnerListingMock: vi.fn(),
  fetchConversationsMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: toastError } }));

vi.mock("../services/authService", () => ({
  AuthServiceError: MockAuthServiceError,
  fetchCurrentUser: fetchCurrentUserMock,
  loginWithBackend: loginWithBackendMock,
  registerWithBackend: registerWithBackendMock,
  logoutFromBackend: vi.fn().mockResolvedValue(undefined),
  logoutFromBackendStorage: vi.fn(),
}));

vi.mock("gsap", () => ({
  gsap: {
    context: (cb: () => void) => { cb(); return { revert: () => undefined }; },
    fromTo: () => undefined,
    from: () => undefined,
  },
}));

vi.mock("../services/listingService", async () => {
  const actual = await vi.importActual("../services/listingService");
  return {
    ...actual,
    fetchOwnerListings: fetchOwnerListingsMock,
    fetchArchivedOwnerListings: fetchArchivedOwnerListingsMock,
    deleteOwnerListing: deleteOwnerListingMock,
    restoreOwnerListing: restoreOwnerListingMock,
    updateOwnerListing: updateOwnerListingMock,
  };
});

vi.mock("../services/bookingService", async () => {
  const actual = await vi.importActual("../services/bookingService");
  return { ...actual, fetchOwnerBookings: fetchOwnerBookingsMock };
});

vi.mock("../services/messagingService", async () => {
  const actual = await vi.importActual("../services/messagingService");
  return { ...actual, fetchConversations: fetchConversationsMock };
});

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function buildOwner(): User {
  return {
    id: "owner_listings_test",
    email: "owner-listings@example.com",
    name: "Owner Listings Test",
    role: "renter",
    createdAt: "2026-03-01T00:00:00Z",
  };
}

function buildCar(overrides: Partial<Car> = {}): Car {
  return {
    id: "car_listings_1",
    ownerId: "owner_listings_test",
    ownerName: "Owner Listings Test",
    make: "Toyota",
    model: "RAV4",
    year: 2024,
    imageUrl: "https://example.com/rav4.jpg",
    imageUrls: ["https://example.com/rav4.jpg"],
    pricePerDay: 89,
    location: "Beltline, Calgary",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "hybrid",
    seats: 5,
    driverOption: "both",
    cargoVolumeL: 560,
    trunkDepthCm: 102,
    trunkWidthCm: 116,
    trunkHeightCm: 58,
    seatsFoldFlat: true,
    description: "A great SUV for weekend trips.",
    available: true,
    features: ["CarPlay", "Heated Seats"],
    createdAt: "2026-03-10T08:00:00Z",
    ...overrides,
  };
}

function buildArchivedCar(base: Car): ArchivedCar {
  return {
    ...base,
    available: false,
    archived: true,
    deletedAt: "2026-04-01T10:00:00Z",
    archiveExpiresAt: "2026-06-30T10:00:00Z",
    archiveDaysRemaining: 90,
  };
}

function buildBooking(owner: User, car: Car, overrides: Partial<Booking> = {}): Booking {
  return {
    id: "booking_listings_1",
    carId: car.id,
    renteeId: "rentee_listings_test",
    renteeName: "Alex Rentee",
    renteeEmail: "alex@example.com",
    ownerId: owner.id,
    startDate: "2099-05-01T09:00:00Z",
    endDate: "2099-05-03T18:00:00Z",
    totalPrice: 267,
    status: "approved",
    createdAt: "2026-03-20T12:00:00Z",
    updatedAt: "2026-03-20T12:00:00Z",
    ...overrides,
  };
}

function buildConversation(owner: User): Conversation {
  return {
    id: "conversation_listings_1",
    participants: {
      renterId: owner.id,
      renterName: owner.name,
      renteeId: "rentee_listings_test",
      renteeName: "Alex Rentee",
    },
    carId: "car_listings_1",
    carInfo: "Toyota RAV4 2024",
    unreadCount: 2,
    updatedAt: "2026-03-24T09:00:00Z",
  };
}

function seedSession(owner: User) {
  localStorage.setItem("roadeo_auth_token", "listings-token");
  fetchCurrentUserMock.mockResolvedValue(owner);
}

function renderRenterListingsPage() {
  const router = createMemoryRouter(
    [
      { path: "/renter/listings", element: <RenterListings /> },
      { path: "/renter/dashboard", element: <div>Dashboard</div> },
      { path: "/renter/bookings", element: <div>Bookings</div> },
      { path: "/renter/messages", element: <div>Messages</div> },
      { path: "/renter/new-listing", element: <div>New Listing</div> },
      { path: "/renter/listings/:id/edit", element: <div>Edit Listing</div> },
      { path: "/login", element: <div>Login</div> },
    ],
    { initialEntries: ["/renter/listings"] },
  );

  return render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("RenterListings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();

    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
    fetchOwnerListingsMock.mockResolvedValue([]);
    fetchArchivedOwnerListingsMock.mockResolvedValue([]);
    fetchOwnerBookingsMock.mockResolvedValue([]);
    fetchConversationsMock.mockResolvedValue([]);
  });

  it("redirects to /login when unauthenticated", async () => {
    renderRenterListingsPage();
    await waitFor(() => expect(screen.getByText("Login")).toBeInTheDocument());
  });

  it("renders the listings page with nav after loading", async () => {
    const owner = buildOwner();
    seedSession(owner);
    fetchOwnerListingsMock.mockResolvedValue([]);

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByText("ROADEO")).toBeInTheDocument());
    expect(screen.getAllByText("Listings").length).toBeGreaterThan(0);
  });

  it("shows a listing card with the car make, model and year", async () => {
    const owner = buildOwner();
    seedSession(owner);
    const car = buildCar();
    fetchOwnerListingsMock.mockResolvedValue([car]);

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByText("Toyota RAV4 2024")).toBeInTheDocument());
  });

  it("shows status counts in the filter bar", async () => {
    const owner = buildOwner();
    seedSession(owner);
    const published = buildCar({ id: "car_pub", available: true, description: "desc" });
    const paused = buildCar({ id: "car_paused", available: false, description: "desc" });
    fetchOwnerListingsMock.mockResolvedValue([published, paused]);

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getAllByText("Toyota RAV4 2024").length).toBe(2));
    expect(screen.getAllByText(/Published/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Paused/).length).toBeGreaterThan(0);
  });

  it("shows an archived listing card with the restore button", async () => {
    const owner = buildOwner();
    seedSession(owner);
    const archived = buildArchivedCar(buildCar());
    fetchArchivedOwnerListingsMock.mockResolvedValue([archived]);

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByText("Toyota RAV4 2024")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /restore/i })).toBeInTheDocument();
  });

  it("shows 'Available this week' when a published car has no upcoming bookings", async () => {
    const owner = buildOwner();
    seedSession(owner);
    fetchOwnerListingsMock.mockResolvedValue([buildCar()]);
    fetchOwnerBookingsMock.mockResolvedValue([]);

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByText(/available this week/i)).toBeInTheDocument());
  });

  it("shows 'Next open' date when a published car has an upcoming approved booking", async () => {
    const owner = buildOwner();
    seedSession(owner);
    const car = buildCar();
    const booking = buildBooking(owner, car, { status: "approved", endDate: "2099-05-03T18:00:00Z" });
    fetchOwnerListingsMock.mockResolvedValue([car]);
    fetchOwnerBookingsMock.mockResolvedValue([booking]);

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByText(/next open/i)).toBeInTheDocument());
  });

  it("shows 'Paused by you' availability for a paused listing", async () => {
    const owner = buildOwner();
    seedSession(owner);
    fetchOwnerListingsMock.mockResolvedValue([buildCar({ available: false })]);

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByText(/paused by you/i)).toBeInTheDocument());
  });

  it("shows 'Complete details to publish' for a draft listing", async () => {
    const owner = buildOwner();
    seedSession(owner);
    fetchOwnerListingsMock.mockResolvedValue([buildCar({ description: "" })]);

    renderRenterListingsPage();

    await waitFor(() =>
      expect(screen.getByText(/complete details to publish/i)).toBeInTheDocument(),
    );
  });

  it("filters listings by search query", async () => {
    const owner = buildOwner();
    seedSession(owner);
    fetchOwnerListingsMock.mockResolvedValue([
      buildCar({ id: "car_1", make: "Toyota", model: "RAV4", year: 2024 }),
      buildCar({ id: "car_2", make: "Honda", model: "Civic", year: 2023 }),
    ]);

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByText("Toyota RAV4 2024")).toBeInTheDocument());

    const searchInput = screen.getByPlaceholderText(/search/i);
    await userEvent.type(searchInput, "Honda");

    await waitFor(() => expect(screen.queryByText("Toyota RAV4 2024")).not.toBeInTheDocument());
    expect(screen.getByText("Honda Civic 2023")).toBeInTheDocument();
  });

  it("shows unread badge count from conversations", async () => {
    const owner = buildOwner();
    seedSession(owner);
    fetchConversationsMock.mockResolvedValue([buildConversation(owner)]);

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getAllByText("2").length).toBeGreaterThan(0));
  });

  it("calls updateOwnerListing and shows success toast on toggle availability", async () => {
    const owner = buildOwner();
    seedSession(owner);
    const car = buildCar({ available: true });
    fetchOwnerListingsMock.mockResolvedValue([car]);
    updateOwnerListingMock.mockResolvedValue({ ...car, available: false });

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByText("Toyota RAV4 2024")).toBeInTheDocument());

    const pauseButton = screen.getByRole("button", { name: /pause listing/i });
    await userEvent.click(pauseButton);

    await waitFor(() =>
      expect(updateOwnerListingMock).toHaveBeenCalledWith(car.id, { available: false }),
    );
    expect(toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/paused/i));
  });

  it("shows error toast when toggle availability fails", async () => {
    const owner = buildOwner();
    seedSession(owner);
    const car = buildCar({ available: true });
    fetchOwnerListingsMock.mockResolvedValue([car]);
    updateOwnerListingMock.mockRejectedValue(new Error("Network error"));

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByText("Toyota RAV4 2024")).toBeInTheDocument());

    const pauseButton = screen.getByRole("button", { name: /pause listing/i });
    await userEvent.click(pauseButton);

    await waitFor(() => expect(toastError).toHaveBeenCalled());
  });

  it("calls restoreOwnerListing and shows success toast on restore", async () => {
    const owner = buildOwner();
    seedSession(owner);
    const base = buildCar();
    const archived = buildArchivedCar(base);
    const restored = buildCar({ id: base.id, available: true });
    fetchArchivedOwnerListingsMock.mockResolvedValue([archived]);
    restoreOwnerListingMock.mockResolvedValue(restored);

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByRole("button", { name: /restore/i })).toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: /restore/i }));

    await waitFor(() =>
      expect(restoreOwnerListingMock).toHaveBeenCalledWith(base.id),
    );
    expect(toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/restored/i));
  });

  it("shows error toast when restore fails", async () => {
    const owner = buildOwner();
    seedSession(owner);
    const archived = buildArchivedCar(buildCar());
    fetchArchivedOwnerListingsMock.mockResolvedValue([archived]);
    restoreOwnerListingMock.mockRejectedValue(new Error("Network error"));

    renderRenterListingsPage();

    await waitFor(() => expect(screen.getByRole("button", { name: /restore/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /restore/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
  });
});
