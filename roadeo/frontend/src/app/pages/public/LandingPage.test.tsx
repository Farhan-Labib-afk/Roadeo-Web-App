import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { LandingPage } from "./LandingPage";

jest.mock("../../services/carInventoryService", () => ({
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

test("renders landing page with backend data", async () => {
  render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>
  );

  expect(await screen.findByText(/Test Car/i)).toBeInTheDocument();
});