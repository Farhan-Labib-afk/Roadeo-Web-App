import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { PublicProfile } from "./PublicProfile";

const mockNavigate = vi.fn();
const mockUseAuth = vi.fn();
const mockUseParams = vi.fn();
const mockUseQuery = vi.fn();

vi.mock("react-router", () => ({
  useNavigate: () => mockNavigate,
  useParams: () => mockUseParams(),
  Link: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("../context/authShared", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: (args: unknown) => mockUseQuery(args),
}));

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

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: null,
      })
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: null,
      });

    render(<PublicProfile />);

    expect(mockNavigate).toHaveBeenCalledWith("/login");
  });

  it("shows invalid ID message when no id param", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1", name: "Test User" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: undefined });

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: null,
      })
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: null,
      });

    render(<PublicProfile />);

    expect(screen.getByText(/Invalid user ID\./i)).toBeInTheDocument();
  });

  it("shows loading skeleton when profile is loading", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1", name: "Test User" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: true,
        isError: false,
        data: null,
      })
      .mockReturnValueOnce({
        isLoading: true,
        isError: false,
        data: null,
      });

    const { container } = render(<PublicProfile />);

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("shows error when profile fails", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1", name: "Test User" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: false,
        isError: true,
        data: null,
      })
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: null,
      });

    render(<PublicProfile />);

    expect(await screen.findByText(/User not found/i)).toBeInTheDocument();
    expect(
      screen.getByText(/This profile doesn't exist or is unavailable\./i)
    ).toBeInTheDocument();
  });

  it("renders profile data correctly", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1", name: "Test User" },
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
        isError: false,
        data: mockReviews,
      });

    render(<PublicProfile />);

    expect(await screen.findByText("John Doe")).toBeInTheDocument();
    expect(screen.getByText(/Calgary/i)).toBeInTheDocument();
    expect(screen.getByText(/ID Verified/i)).toBeInTheDocument();
    expect(screen.getByText("4.5")).toBeInTheDocument();
    expect(screen.getByText(/2 reviews/i)).toBeInTheDocument();
  });

  it("shows empty reviews message", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1", name: "Test User" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: {
          name: "John Doe",
          location: "Calgary",
          createdAt: "2020-01-01",
          verification: { idVerified: false },
        },
      })
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: {
          ratingAvg: 0,
          ratingCount: 0,
          reviews: [],
        },
      });

    render(<PublicProfile />);

    const matches = await screen.findAllByText(/No reviews yet/i);
    expect(matches.length).toBeGreaterThan(0);
    expect(
      screen.getByText(/Reviews will appear after completed trips\./i)
    ).toBeInTheDocument();
  });

  it("renders reviews when available", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1", name: "Test User" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    const mockProfile = {
      name: "John Doe",
      location: "Calgary",
      createdAt: "2020-01-01",
      verification: { idVerified: false },
    };

    const mockReviews = {
      ratingAvg: 5,
      ratingCount: 1,
      reviews: [
        {
          id: "r1",
          reviewerName: "Alice Smith",
          rating: 5,
          comment: "Great!",
          createdAt: "2023-01-01",
          carTitle: "Toyota Camry",
        },
      ],
    };

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: mockProfile,
      })
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: mockReviews,
      });

    render(<PublicProfile />);

    expect(await screen.findByText("Alice Smith")).toBeInTheDocument();
    expect(screen.getByText("Great!")).toBeInTheDocument();
    expect(screen.getByText("Toyota Camry")).toBeInTheDocument();
  });

  it("navigates back when back button clicked", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "1", name: "Test User" },
      isAuthReady: true,
    });

    mockUseParams.mockReturnValue({ id: "123" });

    mockUseQuery
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: {
          name: "John Doe",
          location: "Calgary",
          createdAt: "2020-01-01",
          verification: { idVerified: false },
        },
      })
      .mockReturnValueOnce({
        isLoading: false,
        isError: false,
        data: {
          ratingAvg: 0,
          ratingCount: 0,
          reviews: [],
        },
      });

    render(<PublicProfile />);

    const backButton = await screen.findByRole("button");
    fireEvent.click(backButton);

    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });
});