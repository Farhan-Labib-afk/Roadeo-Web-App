import { render, screen, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { User } from "../types";
import { CarDetails } from "./CarDetails";

const { fetchInventoryCarDetailMock, createBookingRequestMock, toastSuccess, toastError } =
  vi.hoisted(() => ({
    fetchInventoryCarDetailMock: vi.fn(),
    createBookingRequestMock: vi.fn(),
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

vi.mock("../utils/mockData", async () => {
  const actual = await vi.importActual("../utils/mockData");
  return {
    ...actual,
    getCarById: vi.fn(() => undefined),
    getConversations: vi.fn(() => []),
    getConversationMessages: vi.fn(() => []),
    getOrCreateConversationId: vi.fn(() => "conversation_detail_test"),
    saveCar: vi.fn(),
    saveMessage: vi.fn(),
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

  localStorage.setItem("roadeo_user", JSON.stringify(user));
  localStorage.setItem("roadeo_users", JSON.stringify([user]));
}

function renderCarDetailsPage() {
  const router = createMemoryRouter(
    [
      { path: "/rentee/car/:id", element: <CarDetails /> },
      { path: "/rentee/trips", element: <div>Trips</div> },
      { path: "/login", element: <div>Login</div> },
    ],
    { initialEntries: ["/rentee/car/car_detail_test?from=2026-04-10&to=2026-04-12"] },
  );

  return render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

describe("CarDetails", () => {
  beforeEach(() => {
    fetchInventoryCarDetailMock.mockReset();
    createBookingRequestMock.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    localStorage.clear();
    sessionStorage.clear();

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
});
