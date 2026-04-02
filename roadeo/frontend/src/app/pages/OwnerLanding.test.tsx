import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { OwnerLanding } from "./OwnerLanding";

jest.mock("../services/carInventoryService", () => ({
  fetchCarInventory: jest.fn().mockResolvedValue({
    items: [
      {
        id: "1",
        make: "Test",
        model: "Car",
        imageUrl: "",
        location: "Test City",
        city: "Test City",
        pricePerDay: 100,
        available: true,
      },
    ],
  }),
}));

test("renders owner landing with backend data", async () => {
  render(
    <MemoryRouter>
      <OwnerLanding />
    </MemoryRouter>
  );

  expect(await screen.findByText(/Test Car/i)).toBeInTheDocument();
});