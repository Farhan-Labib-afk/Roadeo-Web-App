import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, it, expect, vi } from "vitest";
import { OwnerLanding } from "./OwnerLanding";

vi.mock("../services/carInventoryService", () => ({
  fetchCarInventory: vi.fn().mockResolvedValue({
    totalAvailable: 1,
    compatible: [
      {
        car: {
          id: "1",
          make: "Test",
          model: "Car",
          imageUrl: "",
          location: "Test City",
          city: "Test City",
          pricePerDay: 100,
          available: true,
        },
      },
    ],
  }),
}));

describe("OwnerLanding", () => {
  it("renders owner landing with backend data", async () => {
    render(
      <MemoryRouter>
        <OwnerLanding />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Test Car/i)).toBeInTheDocument();
  });
});