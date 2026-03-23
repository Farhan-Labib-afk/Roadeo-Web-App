import { render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Car, User } from "../types";
import { NewListing } from "./NewListing";

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccess,
    error: toastError,
  },
}));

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
  localStorage.setItem("roadeo_users", JSON.stringify([owner]));
  localStorage.setItem("roadeo_cars", JSON.stringify([ownedCar]));
  localStorage.setItem("roadeo_bookings", JSON.stringify([]));
  localStorage.setItem("roadeo_messages", JSON.stringify([]));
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
    toastSuccess.mockClear();
    toastError.mockClear();
    localStorage.clear();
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
