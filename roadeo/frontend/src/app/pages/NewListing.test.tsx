import { render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Car, User } from "../types";
import { NewListing } from "./NewListing";

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  logoutFromBackendStorageMock,
  fetchOwnerBookingsMock,
  fetchConversationsMock,
  fetchOwnerListingDetailMock,
  createOwnerListingMock,
  updateOwnerListingMock,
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
    logoutFromBackendStorageMock: vi.fn(),
    fetchOwnerBookingsMock: vi.fn(),
    fetchConversationsMock: vi.fn(),
    fetchOwnerListingDetailMock: vi.fn(),
    createOwnerListingMock: vi.fn(),
    updateOwnerListingMock: vi.fn(),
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
    fetchOwnerListingDetail: fetchOwnerListingDetailMock,
    createOwnerListing: createOwnerListingMock,
    updateOwnerListing: updateOwnerListingMock,
  };
});

function seedOwnerSession() {
  const owner: User = {
    id: "owner_test",
    email: "owner@example.com",
    name: "Owner Test",
    role: "renter",
    createdAt: "2026-03-22T10:00:00Z",
  };

  const ownedCar: Car = {
    id: "car_test_edit",
    ownerId: owner.id,
    ownerName: owner.name,
    make: "Toyota",
    model: "RAV4",
    year: 2024,
    imageUrl: "https://example.com/car-1.jpg",
    imageUrls: [
      "https://example.com/car-1.jpg",
      "https://example.com/car-2.jpg",
      "https://example.com/car-3.jpg",
    ],
    pricePerDay: 82,
    location: "Downtown Calgary",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "hybrid",
    seats: 5,
    driverOption: "both",
    cargoVolumeL: 580,
    trunkDepthCm: 108,
    trunkWidthCm: 118,
    trunkHeightCm: 57,
    seatsFoldFlat: true,
    description: "A reliable crossover for weekend trips.",
    available: true,
    features: ["Bluetooth", "Backup Camera", "Apple CarPlay"],
    createdAt: "2026-03-20T10:00:00Z",
  };

  localStorage.setItem("roadeo_user", JSON.stringify(owner));
  localStorage.setItem("roadeo_auth_token", "owner-new-listing-token");

  fetchCurrentUserMock.mockResolvedValue(owner);
  fetchOwnerBookingsMock.mockResolvedValue([]);
  fetchConversationsMock.mockResolvedValue([]);
  fetchOwnerListingDetailMock.mockResolvedValue(ownedCar);
}

function renderEditListingPage() {
  const router = createMemoryRouter(
    [
      { path: "/renter/listings/edit/:id", element: <NewListing /> },
      { path: "/renter/listings", element: <div>Listings</div> },
      { path: "/login", element: <div>Login</div> },
    ],
    { initialEntries: ["/renter/listings/edit/car_test_edit"] },
  );

  return render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

describe("NewListing", () => {
  beforeEach(() => {
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    logoutFromBackendStorageMock.mockReset();
    fetchOwnerBookingsMock.mockReset();
    fetchConversationsMock.mockReset();
    fetchOwnerListingDetailMock.mockReset();
    createOwnerListingMock.mockReset();
    updateOwnerListingMock.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    localStorage.clear();
    sessionStorage.clear();

    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
    fetchOwnerBookingsMock.mockResolvedValue([]);
    fetchConversationsMock.mockResolvedValue([]);
  });

  it("prefills the form from an existing owner listing in edit mode", async () => {
    seedOwnerSession();
    renderEditListingPage();

    expect(await screen.findByDisplayValue("Toyota")).toBeInTheDocument();
    expect(screen.getByDisplayValue("RAV4")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Downtown Calgary")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Update listing" }),
    ).toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
  });
});
