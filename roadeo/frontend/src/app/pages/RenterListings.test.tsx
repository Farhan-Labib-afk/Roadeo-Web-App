

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Booking, Conversation, User } from "../types";
import { RenterListings } from "./RenterListings";

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  fetchOwnerBookingsMock,
  fetchConversationsMock,
  fetchOwnerListingsMock,
  fetchArchivedOwnerListingsMock,
  updateOwnerListingMock,
  deleteOwnerListingMock,
  restoreOwnerListingMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => {
  class MockAuthServiceError extends Error {
    status: number;
    code: string;

    constructor(message: string, status: number, code: string) {
      super(message);
      this.name = "AuthServiceError";
      this.status = status;
      this.code = code;
    }
  }

  return {
    MockAuthServiceError,
    fetchCurrentUserMock: vi.fn(),
    loginWithBackendMock: vi.fn(),
    registerWithBackendMock: vi.fn(),
    fetchOwnerBookingsMock: vi.fn(),
    fetchConversationsMock: vi.fn(),
    fetchOwnerListingsMock: vi.fn(),
    fetchArchivedOwnerListingsMock: vi.fn(),
    updateOwnerListingMock: vi.fn(),
    deleteOwnerListingMock: vi.fn(),
    restoreOwnerListingMock: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
  };
});

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccess,
    error: toastError,
  },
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

vi.mock("../services/authService", () => ({
  AuthServiceError: MockAuthServiceError,
  fetchCurrentUser: fetchCurrentUserMock,
  loginWithBackend: loginWithBackendMock,
  registerWithBackend: registerWithBackendMock,
  logoutFromBackend: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../services/bookingService", async () => {
  const actual = await vi.importActual("../services/bookingService");
  return {
    ...actual,
    fetchOwnerBookings: fetchOwnerBookingsMock,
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
    fetchArchivedOwnerListings: fetchArchivedOwnerListingsMock,
    updateOwnerListing: updateOwnerListingMock,
    deleteOwnerListing: deleteOwnerListingMock,
    restoreOwnerListing: restoreOwnerListingMock,
  };
});

function hasTextContent(text: RegExp) {
    return (_content: string, element: Element | null) =>
      !!element && text.test(element.textContent?.replace(/\s+/g, " ").trim() ?? "");
  }

function seedOwnerSession(): User {
  const owner: User = {
    id: "owner_listings_test",
    email: "owner-listings@example.com",
    name: "Owner Listings Test",
    role: "renter",
    createdAt: "2026-03-22T10:00:00Z",
  };

  localStorage.setItem("roadeo_auth_token", "owner-listings-token");
  fetchCurrentUserMock.mockResolvedValue(owner);

  return owner;
}

function buildOwnerListing(overrides: Record<string, unknown> = {}) {
  return {
    id: "car_live_1",
    ownerId: "owner_listings_test",
    ownerName: "Owner Listings Test",
    make: "Toyota",
    model: "Camry",
    year: 2024,
    imageUrl: "https://example.com/camry-1.jpg",
    imageUrls: [
      "https://example.com/camry-1.jpg",
      "https://example.com/camry-2.jpg",
      "https://example.com/camry-3.jpg",
    ],
    pricePerDay: 72,
    location: "Downtown Calgary",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "hybrid",
    seats: 5,
    driverOption: "both",
    cargoVolumeL: 430,
    trunkDepthCm: 90,
    trunkWidthCm: 104,
    trunkHeightCm: 50,
    seatsFoldFlat: false,
    description: "Reliable daily driver for city trips.",
    available: true,
    features: ["Bluetooth", "Backup Camera"],
    createdAt: "2026-03-20T10:00:00Z",
    ...overrides,
  };
}

function buildArchivedListing(overrides: Record<string, unknown> = {}) {
  return {
    ...buildOwnerListing({
      id: "car_archived_1",
      make: "Mazda",
      model: "CX-5",
      available: false,
      imageUrl: "https://example.com/cx5-1.jpg",
      imageUrls: [
        "https://example.com/cx5-1.jpg",
        "https://example.com/cx5-2.jpg",
        "https://example.com/cx5-3.jpg",
      ],
      description: "Archived SUV listing.",
    }),
    archived: true,
    deletedAt: "2026-04-01T10:00:00.000Z",
    archiveExpiresAt: "2026-06-30T10:00:00.000Z",
    archiveDaysRemaining: 82,
    ...overrides,
  };
}

function buildBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: overrides.id ?? "booking_1",
    carId: overrides.carId ?? "car_live_1",
    renteeId: overrides.renteeId ?? "rentee_1",
    renteeName: overrides.renteeName ?? "Rentee One",
    renteeEmail: overrides.renteeEmail ?? "rentee@example.com",
    ownerId: overrides.ownerId ?? "owner_listings_test",
    startDate: overrides.startDate ?? "2026-04-20T09:00:00Z",
    endDate: overrides.endDate ?? "2026-04-22T18:00:00Z",
    totalPrice: overrides.totalPrice ?? 144,
    status: overrides.status ?? "approved",
    message: overrides.message,
    createdAt: overrides.createdAt ?? "2026-04-10T10:00:00Z",
    updatedAt: overrides.updatedAt ?? "2026-04-10T10:00:00Z",
  };
}

function buildConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: overrides.id ?? "conversation_1",
    participants:
      overrides.participants ?? {
        renterId: "owner_listings_test",
        renterName: "Owner Listings Test",
        renteeId: "rentee_1",
        renteeName: "Rentee One",
      },
    carId: overrides.carId ?? "car_live_1",
    carInfo: overrides.carInfo ?? "Toyota Camry 2024",
    lastMessage: overrides.lastMessage,
    unreadCount: overrides.unreadCount ?? 0,
    updatedAt: overrides.updatedAt ?? "2026-04-10T10:00:00Z",
  };
}

function renderRenterListingsPage() {
  const router = createMemoryRouter(
    [
      { path: "/renter/listings", element: <RenterListings /> },
      { path: "/renter/dashboard", element: <div>Dashboard</div> },
      { path: "/renter/bookings", element: <div>Bookings</div> },
      { path: "/renter/messages", element: <div>Messages</div> },
      { path: "/renter/car/:id", element: <div>View car</div> },
      { path: "/renter/listings/edit/:id", element: <div>Edit listing</div> },
      { path: "/renter/listings/new", element: <div>New listing</div> },
      { path: "/profile", element: <div>Profile</div> },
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

describe("RenterListings", () => {
  beforeEach(() => {
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    fetchOwnerBookingsMock.mockReset();
    fetchConversationsMock.mockReset();
    fetchOwnerListingsMock.mockReset();
    fetchArchivedOwnerListingsMock.mockReset();
    updateOwnerListingMock.mockReset();
    deleteOwnerListingMock.mockReset();
    restoreOwnerListingMock.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    localStorage.clear();
    sessionStorage.clear();

    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
    fetchOwnerBookingsMock.mockResolvedValue([]);
    fetchConversationsMock.mockResolvedValue([]);
    fetchOwnerListingsMock.mockResolvedValue([]);
    fetchArchivedOwnerListingsMock.mockResolvedValue([]);
  });

  it("renders owner listings and archive counts from backend data", async () => {
    seedOwnerSession();

    fetchOwnerListingsMock.mockResolvedValue([
      buildOwnerListing(),
      buildOwnerListing({
        id: "car_paused_1",
        make: "Honda",
        model: "CR-V",
        available: false,
        description: "Paused SUV listing.",
      }),
    ]);
    fetchArchivedOwnerListingsMock.mockResolvedValue([
      buildArchivedListing(),
    ]);
    fetchOwnerBookingsMock.mockResolvedValue([
      buildBooking(),
    ]);
    fetchConversationsMock.mockResolvedValue([
      buildConversation({ unreadCount: 2 }),
    ]);

    renderRenterListingsPage();

    expect(await screen.findByText("Your listings")).toBeInTheDocument();
    expect(screen.getAllByText("Archived").length).toBeGreaterThan(0);
    expect(screen.getByText(hasTextContent(/Toyota Camry 2024/i))).toBeInTheDocument();
    expect(screen.getByText(hasTextContent(/Honda CR-V 2024/i))).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("3")).toBeInTheDocument();
      expect(screen.getAllByText("1").length).toBeGreaterThan(0);
    });
  });

  it("filters archived listings and shows restore action", async () => {
    const user = userEvent.setup();
    seedOwnerSession();

    fetchOwnerListingsMock.mockResolvedValue([
      buildOwnerListing(),
    ]);
    fetchArchivedOwnerListingsMock.mockResolvedValue([
      buildArchivedListing({
        make: "Mazda",
        model: "CX-5",
      }),
    ]);

    renderRenterListingsPage();

    expect(await screen.findByText("Your listings")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Archived" }));

    expect(screen.getByText(hasTextContent(/Mazda CX-5 2024/i))).toBeInTheDocument();
    expect(screen.queryByText(hasTextContent(/Toyota Camry 2024/i))).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Restore/i })).toBeInTheDocument();
    expect(screen.getByText(/Archived on/i)).toBeInTheDocument();
  });

  it("restores an archived listing and moves it back into active listings", async () => {
    const user = userEvent.setup();
    seedOwnerSession();

    fetchOwnerListingsMock.mockResolvedValue([]);
    fetchArchivedOwnerListingsMock.mockResolvedValue([
      buildArchivedListing({
        id: "car_archived_restore",
        make: "Audi",
        model: "Q5",
      }),
    ]);

    restoreOwnerListingMock.mockResolvedValue(
      buildOwnerListing({
        id: "car_archived_restore",
        make: "Audi",
        model: "Q5",
        available: true,
      }),
    );

    renderRenterListingsPage();

    expect(await screen.findByText("Your listings")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Archived" }));
    const restoreButton = await screen.findByRole("button", { name: /Restore/i });
    await user.click(restoreButton);

    await waitFor(() => {
      expect(restoreOwnerListingMock).toHaveBeenCalledWith("car_archived_restore");
    });

    expect(toastSuccess).toHaveBeenCalledWith("Listing restored and visible to renters");

    await user.click(screen.getByRole("button", { name: "Published" }));
    expect(await screen.findByRole("heading", { name: /Audi Q5 2024/i })).toBeInTheDocument();
  });

  it("archives a live listing after confirmation", async () => {
    const user = userEvent.setup();
    seedOwnerSession();

    fetchOwnerListingsMock.mockResolvedValue([
      buildOwnerListing({
        id: "car_to_archive",
        make: "Subaru",
        model: "Outback",
      }),
    ]);
    fetchArchivedOwnerListingsMock
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        buildArchivedListing({
          id: "car_to_archive",
          make: "Subaru",
          model: "Outback",
        }),
      ]);

    deleteOwnerListingMock.mockResolvedValue(undefined);

    renderRenterListingsPage();

    expect(await screen.findByText("Your listings")).toBeInTheDocument();

    const listingText = screen.getByText(hasTextContent(/Subaru Outback 2024/i));
    const listingCard = listingText.closest("article");
    expect(listingCard).not.toBeNull();

    const archiveTrigger = within(listingCard as HTMLElement).getByRole("button", { name: /Archive/i });
    await user.click(archiveTrigger);

    expect(await screen.findByText("Archive listing")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Archive listing" }));

    await waitFor(() => {
      expect(deleteOwnerListingMock).toHaveBeenCalledWith("car_to_archive");
    });

    expect(fetchArchivedOwnerListingsMock).toHaveBeenCalledTimes(2);
    expect(toastSuccess).toHaveBeenCalledWith("Listing archived for 90 days");
  });

  it("pauses a published listing through the toggle action", async () => {
    const user = userEvent.setup();
    seedOwnerSession();

    fetchOwnerListingsMock.mockResolvedValue([
      buildOwnerListing({
        id: "car_pause_test",
        make: "Nissan",
        model: "Rogue",
        available: true,
      }),
    ]);
    fetchArchivedOwnerListingsMock.mockResolvedValue([]);

    updateOwnerListingMock.mockResolvedValue(
      buildOwnerListing({
        id: "car_pause_test",
        make: "Nissan",
        model: "Rogue",
        available: false,
      }),
    );

    renderRenterListingsPage();

    expect(await screen.findByText("Your listings")).toBeInTheDocument();

    const nissanHeading = screen.getByText(hasTextContent(/Nissan Rogue 2024/i));
    const listingCard = nissanHeading.closest("article");
    expect(listingCard).not.toBeNull();

    const pauseButton = within(listingCard as HTMLElement).getByRole("button", {
      name: /Pause listing/i,
    });

    await user.click(pauseButton);

    await waitFor(() => {
      expect(updateOwnerListingMock).toHaveBeenCalledWith("car_pause_test", { available: false });
    });

    expect(toastSuccess).toHaveBeenCalledWith("Listing paused and hidden from search");
  });
});
