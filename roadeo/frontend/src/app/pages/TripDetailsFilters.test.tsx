import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { TripDetailsFilters } from "./TripDetailsFilters";

const mockNavigate = vi.fn();
const mockUseAuth = vi.fn();
const mockSearchParams = new URLSearchParams();

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useSearchParams: () => [mockSearchParams],
    Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  };
});

vi.mock("../context/authShared", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("gsap", () => ({
  gsap: {
    context: (callback: () => void) => {
      callback();
      return { revert: vi.fn() };
    },
    timeline: () => ({
      from: vi.fn().mockReturnThis(),
    }),
    from: vi.fn(),
  },
}));

describe("TripDetailsFilters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams.forEach((_, key) => mockSearchParams.delete(key));

    mockUseAuth.mockReturnValue({
      user: { id: "u1", name: "Test User" },
      isAuthenticated: true,
      isAuthReady: true,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      syncUserFromStorage: vi.fn(),
    });
  });

  it("renders the trip details screen after loading", async () => {
    render(<TripDetailsFilters />);

    expect(await screen.findByText(/Tell us about your trip/i)).toBeInTheDocument();
    expect(screen.getByText(/Where will you be driving\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Estimated daily distance/i)).toBeInTheDocument();
    expect(screen.getByText(/What are you bringing\?/i)).toBeInTheDocument();
  });

  it("redirects unauthenticated users to login", async () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isAuthenticated: false,
      isAuthReady: true,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      syncUserFromStorage: vi.fn(),
    });

    render(<TripDetailsFilters />);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/login?mode=rent");
    });
  });

  it("shows validation error when continue is clicked without selecting a zone", async () => {
    render(<TripDetailsFilters />);

    const continueButton = await screen.findByRole("button", {
      name: /Show Matching Cars/i,
    });

    fireEvent.click(continueButton);

    expect(
      await screen.findByText(
        /Choose where you expect to drive so we can match the right cars\./i,
      ),
    ).toBeInTheDocument();
  });

  it("allows selecting a zone and continues to search", async () => {
    render(<TripDetailsFilters />);

    const zoneButton = await screen.findByRole("button", {
      name: /Within city/i,
    });
    fireEvent.click(zoneButton);

    const continueButton = screen.getByRole("button", {
      name: /Show Matching Cars/i,
    });
    fireEvent.click(continueButton);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(
        expect.stringMatching(/^\/rentee\/search\?/),
      );
    });

    expect(mockNavigate).toHaveBeenCalledWith(
      expect.stringContaining("zone=within_city"),
    );
  });

  it("skip for now navigates with tripDetails=skipped", async () => {
    render(<TripDetailsFilters />);

    const skipButton = await screen.findByRole("button", {
      name: /Skip for now/i,
    });
    fireEvent.click(skipButton);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(
        expect.stringContaining("tripDetails=skipped"),
      );
    });
  });

  it("sanitizes total trip distance input to numbers only", async () => {
    render(<TripDetailsFilters />);

    const input = await screen.findByPlaceholderText(/e\.g\., 800 km total/i);
    fireEvent.change(input, { target: { value: "8ab0!0" } });

    expect(input).toHaveValue("800");
  });

  it("renders cargo preset options from cargoFit", async () => {
    render(<TripDetailsFilters />);

    expect(await screen.findByRole("button", { name: /Fits 2 carry-ons/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Fits 3 large suitcases/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Fits stroller/i })).toBeInTheDocument();
  });

  it("includes selected cargo preset in navigation params", async () => {
    render(<TripDetailsFilters />);

    fireEvent.click(await screen.findByRole("button", { name: /Within city/i }));
    fireEvent.click(screen.getByRole("button", { name: /Fits stroller/i }));
    fireEvent.click(screen.getByRole("button", { name: /Show Matching Cars/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(
        expect.stringContaining("cargoPreset=stroller"),
      );
    });
  });

  it("toggles seats fold flat and includes it in navigation params", async () => {
    render(<TripDetailsFilters />);

    fireEvent.click(await screen.findByRole("button", { name: /Within city/i }));
    fireEvent.click(screen.getByRole("button", { name: /Seats fold flat/i }));
    fireEvent.click(screen.getByRole("button", { name: /Show Matching Cars/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(
        expect.stringContaining("seatsFlat=1"),
      );
    });
  });
});