import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { VerifyStudent } from "./VerifyStudent";

const mockNavigate = vi.fn();
const mockGet = vi.fn();

vi.mock("react-router", () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [
    {
      get: mockGet,
    },
  ],
}));

describe("VerifyStudent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn();
  });

  it("shows loading initially", () => {
    mockGet.mockReturnValue("token123");
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockReturnValue(new Promise(() => {}));

    render(<VerifyStudent />);

    expect(screen.getByText(/Verifying\.\.\./i)).toBeInTheDocument();
  });

  it("shows error when token is missing", async () => {
    mockGet.mockReturnValue(null);

    render(<VerifyStudent />);

    expect(await screen.findByText(/Link invalid or expired/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Request a new verification email from your profile\./i)
    ).toBeInTheDocument();
  });

  it("calls verify endpoint with token", async () => {
    mockGet.mockReturnValue("abc123");
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
    });

    render(<VerifyStudent />);

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/student/verify-confirm?token=abc123"
      );
    });
  });

  it("shows success state when verification succeeds", async () => {
    mockGet.mockReturnValue("abc123");
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
    });

    render(<VerifyStudent />);

    expect(
      await screen.findByText(/Student status verified!/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/You now receive 10% off all bookings\./i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Go to Dashboard/i })
    ).toBeInTheDocument();
  });

  it("shows error state when verification response is not ok", async () => {
    mockGet.mockReturnValue("abc123");
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
    });

    render(<VerifyStudent />);

    expect(await screen.findByText(/Link invalid or expired/i)).toBeInTheDocument();
  });

  it("shows error state when fetch rejects", async () => {
    mockGet.mockReturnValue("abc123");
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("network error")
    );

    render(<VerifyStudent />);

    expect(await screen.findByText(/Link invalid or expired/i)).toBeInTheDocument();
  });

  it("navigates to rentee dashboard when success button is clicked", async () => {
    mockGet.mockReturnValue("abc123");
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
    });

    render(<VerifyStudent />);

    const button = await screen.findByRole("button", {
      name: /Go to Dashboard/i,
    });

    fireEvent.click(button);

    expect(mockNavigate).toHaveBeenCalledWith("/rentee/dashboard");
  });

  it("does not render dashboard button in error state", async () => {
    mockGet.mockReturnValue(null);

    render(<VerifyStudent />);

    await screen.findByText(/Link invalid or expired/i);

    expect(
      screen.queryByRole("button", { name: /Go to Dashboard/i })
    ).not.toBeInTheDocument();
  });
});