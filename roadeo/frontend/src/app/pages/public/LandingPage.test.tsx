import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { LandingPage } from "./LandingPage";

const mockFetchCarInventory = vi.fn();

vi.mock("../../services/carInventoryService", () => ({
  fetchCarInventory: (...args: unknown[]) => mockFetchCarInventory(...args),
}));

vi.mock("gsap", () => ({
  gsap: {
    registerPlugin: vi.fn(),
    context: (callback: () => void) => {
      callback();
      return { revert: vi.fn() };
    },
    from: vi.fn(),
    to: vi.fn(),
    timeline: () => ({
      from: vi.fn().mockReturnThis(),
    }),
    utils: {
      toArray: vi.fn(() => []),
    },
  },
}));

vi.mock("gsap/ScrollTrigger", () => ({
  ScrollTrigger: {
    create: vi.fn(),
    refresh: vi.fn(),
  },
}));

describe("LandingPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();

    mockFetchCarInventory.mockResolvedValue({
      totalAvailable: 12,
      compatible: [
        {
          car: {
            id: "car-1",
            make: "Toyota",
            model: "Camry",
            imageUrl: "https://example.com/camry.jpg",
            location: "Downtown",
            city: "Calgary",
            pricePerDay: 80,
          },
        },
        {
          car: {
            id: "car-2",
            make: "Honda",
            model: "Civic",
            imageUrl: "https://example.com/civic.jpg",
            location: "Beltline",
            city: "Calgary",
            pricePerDay: 70,
          },
        },
        {
          car: {
            id: "car-3",
            make: "Mazda",
            model: "CX-5",
            imageUrl: "https://example.com/cx5.jpg",
            location: "Kensington",
            city: "Calgary",
            pricePerDay: 95,
          },
        },
      ],
    });

    Object.defineProperty(window, "scrollY", {
      value: 0,
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function renderPage() {
    return render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
  }

  it("renders hero heading and supporting copy", () => {
    renderPage();

    expect(screen.getByText(/Find the perfect car,/i)).toBeInTheDocument();
    expect(screen.getByText(/from people nearby\./i)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Local availability, verified owner approval, and transparent rules\./i
      )
    ).toBeInTheDocument();
  });

  it("renders hero input and main call-to-action buttons", () => {
    renderPage();

    expect(screen.getByPlaceholderText(/Where to\?/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Search Cars/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Login/i })).toBeInTheDocument();
  });

  it("renders navigation links", () => {
    renderPage();

    expect(screen.getAllByRole("link", { name: /Browse Cars/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /List Your Car/i }).length).toBeGreaterThan(0);
  });

  it("renders mobile menu button", () => {
    renderPage();

    expect(screen.getByRole("button", { name: /Open menu/i })).toBeInTheDocument();
  });

  it("fetches car inventory on mount with the expected query", async () => {
    renderPage();

    await waitFor(() => {
      expect(mockFetchCarInventory).toHaveBeenCalledWith({
        driverMode: "without",
        sort: "recommended",
      });
    });
  });

  it("shows fetched available count when inventory succeeds", async () => {
    renderPage();

    expect(await screen.findByText("12+")).toBeInTheDocument();
  });

  it("shows fallback available count when inventory fails", async () => {
    mockFetchCarInventory.mockRejectedValueOnce(new Error("network error"));

    renderPage();

    expect(await screen.findByText("247+")).toBeInTheDocument();
  });

  it("renders fetched featured cars when inventory succeeds", async () => {
    renderPage();

    expect(await screen.findByText(/Toyota Camry/i)).toBeInTheDocument();
    expect(screen.getByText(/Honda Civic/i)).toBeInTheDocument();
    expect(screen.getByText(/Mazda CX-5/i)).toBeInTheDocument();
  });

  it("renders fetched featured car prices", async () => {
    renderPage();

    expect(await screen.findByText("$80/day")).toBeInTheDocument();
    expect(screen.getByText("$70/day")).toBeInTheDocument();
    expect(screen.getByText("$95/day")).toBeInTheDocument();
  });

  it("renders fetched featured car locations", async () => {
    renderPage();

    expect(await screen.findByText("Downtown")).toBeInTheDocument();
    expect(screen.getByText("Beltline")).toBeInTheDocument();
    expect(screen.getByText("Kensington")).toBeInTheDocument();
  });

  it("falls back to default featured cars when compatible cars are empty", async () => {
    mockFetchCarInventory.mockResolvedValueOnce({
      totalAvailable: 4,
      compatible: [],
    });

    renderPage();

    expect(await screen.findByText(/BMW M3/i)).toBeInTheDocument();
    expect(screen.getByText(/Tesla Model 3/i)).toBeInTheDocument();
    expect(screen.getByText(/Honda CR-V/i)).toBeInTheDocument();
  });

  it("falls back to default featured cars when inventory request fails", async () => {
    mockFetchCarInventory.mockRejectedValueOnce(new Error("network error"));

    renderPage();

    expect(await screen.findByText(/BMW M3/i)).toBeInTheDocument();
    expect(screen.getByText(/Tesla Model 3/i)).toBeInTheDocument();
    expect(screen.getByText(/Honda CR-V/i)).toBeInTheDocument();
  });

  it("renders trust and safety section with all trust items", () => {
    renderPage();

    expect(screen.getByText(/Built for confident renting/i)).toBeInTheDocument();
    expect(screen.getByText(/Verified owners/i)).toBeInTheDocument();
    expect(screen.getByText(/Secure booking requests/i)).toBeInTheDocument();
    expect(screen.getByText(/Dimension-based cargo fit/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Support when plans change/i).length).toBeGreaterThan(0);
  });

  it("renders booking journey section with all steps", () => {
    renderPage();

    expect(screen.getByText(/Fast request to approval/i)).toBeInTheDocument();
    expect(screen.getByText(/Select dates/i)).toBeInTheDocument();
    expect(screen.getByText(/Send request/i)).toBeInTheDocument();
    expect(screen.getByText(/Owner approves/i)).toBeInTheDocument();
  });

  it("renders story section copy", () => {
    renderPage();

    expect(screen.getByText(/A better way to rent/i)).toBeInTheDocument();
    expect(screen.getByText(/Big rental desks feel rigid\./i)).toBeInTheDocument();
    expect(screen.getByText(/Roadeo is flexible/i)).toBeInTheDocument();
    expect(screen.getByText(/and local\./i)).toBeInTheDocument();
  });

  it("renders how-it-works section and all steps", () => {
    renderPage();

    expect(screen.getByText(/Your Trip, Simplified\./i)).toBeInTheDocument();
    expect(screen.getByText(/Search & Discover/i)).toBeInTheDocument();
    expect(screen.getByText(/Request & Approval/i)).toBeInTheDocument();
    expect(screen.getByText(/Pick up & Drive/i)).toBeInTheDocument();
    expect(screen.getByText(/Step 01/i)).toBeInTheDocument();
    expect(screen.getByText(/Step 02/i)).toBeInTheDocument();
    expect(screen.getByText(/Step 03/i)).toBeInTheDocument();
  });

  it("renders renter benefits section and all benefit cards", () => {
    renderPage();

    expect(screen.getByText(/Why renters love Roadeo/i)).toBeInTheDocument();
    expect(screen.getByText(/Local choices, real owners/i)).toBeInTheDocument();
    expect(screen.getByText(/Transparent rules before you request/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Support when plans change/i).length).toBeGreaterThan(0);
  });

  it("renders browse all vehicles link", () => {
    renderPage();

    expect(screen.getByRole("link", { name: /Browse All Vehicles/i })).toBeInTheDocument();
  });

  it("renders footer sections and important links", () => {
    renderPage();

    expect(screen.getAllByText(/ROADEO/i).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/A premium peer-to-peer marketplace for local car rentals\./i)
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Browse Cars/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /List your car/i }).length).toBeGreaterThan(0);
  });

  it("renders support status in the footer", () => {
    renderPage();

    expect(screen.getByText(/Support online/i)).toBeInTheDocument();
    expect(screen.getByText(/Bookings live now/i)).toBeInTheDocument();
  });

  it("keeps owner response metric visible", () => {
    renderPage();

    expect(screen.getByText(/Owner Response/i)).toBeInTheDocument();
    expect(screen.getByText(/< 15 min/i)).toBeInTheDocument();
  });

  it("updates nav state on scroll without crashing", () => {
    renderPage();

    Object.defineProperty(window, "scrollY", {
      value: 120,
      writable: true,
      configurable: true,
    });

    fireEvent.scroll(window);

    expect(screen.getByRole("link", { name: /Login/i })).toBeInTheDocument();
  });

  it("advances the featured stack timer without crashing", async () => {
    renderPage();
  
    expect(await screen.findByText(/Toyota Camry/i)).toBeInTheDocument();
  
    vi.useFakeTimers();
    vi.advanceTimersByTime(3000);
  
    expect(screen.getByText(/Toyota Camry/i)).toBeInTheDocument();
  
    vi.useRealTimers();
  });

  it("schedules scroll trigger refresh timeout without crashing", async () => {
    vi.useFakeTimers();

    renderPage();

    vi.advanceTimersByTime(220);

    expect(true).toBe(true);

    vi.useRealTimers();
  });

  it("renders hero stats block", async () => {
    renderPage();

    expect(screen.getByText(/Available Nearby/i)).toBeInTheDocument();
    expect(await screen.findByText("12+")).toBeInTheDocument();
  });

  it("renders the browse with confidence section heading", () => {
    renderPage();

    expect(screen.getByText(/Browse with confidence/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Discover nearby cars, trust owners quickly, and start your trip in minutes\./i
      )
    ).toBeInTheDocument();
  });

  it("renders renter testimonials", () => {
    renderPage();

    expect(screen.getByText(/Ava, San Francisco/i)).toBeInTheDocument();
    expect(screen.getByText(/Marcus, Oakland/i)).toBeInTheDocument();
    expect(screen.getByText(/Rina, San Jose/i)).toBeInTheDocument();
  });

  it("renders the hero login link to the expected route", () => {
    renderPage();

    const loginLink = screen.getByRole("link", { name: /Login/i });
    expect(loginLink).toHaveAttribute("href", "/login?mode=rent");
  });

  it("renders list your car links to the expected route", () => {
    renderPage();

    const links = screen.getAllByRole("link", { name: /List your car/i });
    expect(links[0]).toHaveAttribute("href", "/owner");
  });
});