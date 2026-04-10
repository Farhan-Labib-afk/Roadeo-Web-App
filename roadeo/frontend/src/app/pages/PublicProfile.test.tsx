import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { PublicProfile } from "./PublicProfile";

// ---------------- MOCKS ----------------

const mockNavigate = vi.fn();
const mockUseAuth = vi.fn();
const mockUseParams = vi.fn();

vi.mock("react-router", () => ({
  useNavigate: () => mockNavigate,
  useParams: () => mockUseParams(),
  Link: ({ children }: {children: React.ReactNode}) => <div>{children}</div>,
}));

vi.mock("../context/authShared", () => ({
  useAuth: () => mockUseAuth(),
}));

const mockUseQuery = vi.fn();

vi.mock("@tanstack/react-query", () => ({
  useQuery: (args: unknown) => mockUseQuery(args),
}));

// ---------------- TESTS ----------------

describe("PublicProfile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to login if user is not authenticated", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    render(<PublicProfile />);

    expect(mockNavigate).toHaveBeenCalledWith("/login");
  });

  it("shows invalid ID message when no id param", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: undefined });

    render(<PublicProfile />);

    expect(screen.getByText(/Invalid user ID/i)).toBeInTheDocument();
  });

  it("shows loading skeleton when profile is loading", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    mockUseQuery
      .mockReturnValueOnce({ isLoading: true }) // profile
      .mockReturnValueOnce({ isLoading: true }); // reviews

    render(<PublicProfile />);

    expect(document.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("shows error when profile fails", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    mockUseQuery
      .mockReturnValueOnce({ isLoading: false, isError: true }) // profile
      .mockReturnValueOnce({}); // reviews

    render(<PublicProfile />);

    expect(await screen.findByText(/User not found/i)).toBeInTheDocument();
  });

  it("renders profile data correctly", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    const mockProfile = {
      name: "John Doe",
      location: "Calgary",
      createdAt: "2020-01-01",
      verification: { idVerified: true },
    };

    const mockReviews = {
      ratingAvg: 4.5,
      ratingCount: 2,
      reviews: [],
    };

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: mockProfile,
      })
      .mockReturnValueOnce({
        isLoading: false,
        data: mockReviews,
      });

    render(<PublicProfile />);

    expect(await screen.findByText("John Doe")).toBeInTheDocument();
    expect(screen.getByText(/Calgary/i)).toBeInTheDocument();
    expect(screen.getByText(/ID Verified/i)).toBeInTheDocument();
  });

  it("shows empty reviews message", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: false,
        data: {
          name: "John Doe",
          location: "Calgary",
          createdAt: "2020-01-01",
          verification: { idVerified: false },
        },
      })
      .mockReturnValueOnce({
        isLoading: false,
        data: { ratingCount: 0, reviews: [] },
      });

    render(<PublicProfile />);

    expect(await screen.findByText(/No reviews yet/i)).toBeInTheDocument();
  });

  it("renders reviews when available", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    const mockReviews = {
      ratingAvg: 5,
      ratingCount: 1,
      reviews: [
        {
          id: "r1",
          reviewerName: "Alice",
          rating: 5,
          comment: "Great!",
          createdAt: "2023-01-01",
        },
      ],
    };

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: false,
        data: {
          name: "John Doe",
          location: "Calgary",
          createdAt: "2020-01-01",
          verification: { idVerified: false },
        },
      })
      .mockReturnValueOnce({
        isLoading: false,
        data: mockReviews,
      });

    render(<PublicProfile />);

    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Great!")).toBeInTheDocument();
  });

  it("navigates back when back button clicked", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: false,
        data: {
          name: "John Doe",
          location: "Calgary",
          createdAt: "2020-01-01",
          verification: { idVerified: false },
        },
      })
      .mockReturnValueOnce({
        isLoading: false,
        data: { ratingCount: 0, reviews: [] },
      });

    render(<PublicProfile />);

    const button = await screen.findByRole("button");

    fireEvent.click(button);

    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });
});