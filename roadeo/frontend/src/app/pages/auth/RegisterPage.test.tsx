import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { RegisterPage } from "./RegisterPage";
import { toast } from "sonner";

const mockNavigate = vi.fn();
const mockRegister = vi.fn();

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    Link: ({ children, to }: { children: ReactNode; to: string }) => (
      <a href={to}>{children}</a>
    ),
  };
});

vi.mock("../../context/authShared", () => ({
  useAuth: () => ({
    register: mockRegister,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("RegisterPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the registration form", () => {
    render(<RegisterPage />);

    expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Email$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Phone Number \(optional\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Create Account/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Create Account/i })).toBeInTheDocument();
  });

  it("updates form fields when the user types", () => {
    render(<RegisterPage />);

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Jane Doe" },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "jane@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Phone Number \(optional\)/i), {
      target: { value: "+1 555-0123" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "password123" },
    });

    expect(screen.getByLabelText(/Full Name/i)).toHaveValue("Jane Doe");
    expect(screen.getByLabelText(/^Email$/i)).toHaveValue("jane@example.com");
    expect(screen.getByLabelText(/Phone Number \(optional\)/i)).toHaveValue("+1 555-0123");
    expect(screen.getByLabelText(/^Password$/i)).toHaveValue("password123");
  });

  it("submits rentee registration successfully and redirects to rent login", async () => {
    mockRegister.mockResolvedValue({ success: true });

    render(<RegisterPage />);

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Jane Doe" },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "jane@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith({
        name: "Jane Doe",
        email: "jane@example.com",
        phone: "",
        password: "password123",
        role: "rentee",
      });
    });

    expect(toast.success).toHaveBeenCalledWith("Account created. Please sign in.");
    expect(mockNavigate).toHaveBeenCalledWith("/login?mode=rent", { replace: true });
  });

  it("submits renter registration successfully and redirects to list login", async () => {
    mockRegister.mockResolvedValue({ success: true });

    render(<RegisterPage />);

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "John Owner" },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "john@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByLabelText(/List my car/i));
    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith({
        name: "John Owner",
        email: "john@example.com",
        phone: "",
        password: "password123",
        role: "renter",
      });
    });

    expect(mockNavigate).toHaveBeenCalledWith("/login?mode=list", { replace: true });
  });

  it("shows returned error message when registration fails", async () => {
    mockRegister.mockResolvedValue({
      success: false,
      error: "Email already registered",
    });

    render(<RegisterPage />);

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Jane Doe" },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "jane@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(await screen.findByText("Email already registered")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Email already registered");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("falls back to generic error message when registration fails without error text", async () => {
    mockRegister.mockResolvedValue({
      success: false,
    });

    render(<RegisterPage />);

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Jane Doe" },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "jane@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(await screen.findByText("Registration failed")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Registration failed");
  });

  it("disables the submit button and shows loading text while submitting", async () => {
    let resolveRegister: (value: { success: boolean; error?: string }) => void = () => {};
    mockRegister.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRegister = resolve;
        }),
    );

    render(<RegisterPage />);

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Jane Doe" },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "jane@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(screen.getByRole("button", { name: /Creating account\.\.\./i })).toBeDisabled();

    resolveRegister({ success: true });

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalled();
    });
  });

  it("updates the sign-in link when the selected role changes", () => {
    render(<RegisterPage />);

    const signInLink = screen.getByRole("link", { name: /Sign in/i });
    expect(signInLink).toHaveAttribute("href", "/login?mode=rent");

    fireEvent.click(screen.getByLabelText(/List my car/i));
    expect(signInLink).toHaveAttribute("href", "/login?mode=list");
  });
});