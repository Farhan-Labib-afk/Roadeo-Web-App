import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { LoginPage } from "./LoginPage";
import { toast } from "sonner";

const mockNavigate = vi.fn();
const mockLogin = vi.fn();
const mockSetSearchParams = vi.fn();
const mockUseAuth = vi.fn();

// Mutable query params per test
let mockSearchParams = new URLSearchParams();

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useSearchParams: () => [mockSearchParams, mockSetSearchParams],
  };
});

vi.mock("../../context/authShared", () => ({
  useAuth: () => mockUseAuth(),
}));

function renderLoginPage(initialEntry = "/login?mode=rent") {
  const router = createMemoryRouter(
    [
      { path: "/login", element: <LoginPage /> },
      { path: "/rentee/dashboard", element: <div>Rentee Dashboard</div> },
      { path: "/renter/dashboard", element: <div>Renter Dashboard</div> },
      { path: "/admin/dashboard", element: <div>Admin Dashboard</div> },
    ],
    { initialEntries: [initialEntry] },
  );

  return render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

describe("LoginPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();

    mockUseAuth.mockReturnValue({
      login: mockLogin,
      isAuthenticated: false,
      user: null,
    });
  });

  it("renders the login form", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { name: /Sign In/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Email$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign In/i })).toBeInTheDocument();
  });

  it("defaults to rent mode when there is no mode query", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/Access your account to browse and request trips\./i)
    ).toBeInTheDocument();
  });

  it("shows list mode copy when mode=list is present", () => {
    mockSearchParams = new URLSearchParams("mode=list");

    loginWithBackendMock.mockResolvedValue({
      id: "rentee_login_test",
      email: "rentee@example.com",
      name: "Rentee Login",
      role: "rentee",
      createdAt: "2026-03-22T10:00:00Z",
    });

    await user.type(screen.getByLabelText("Email"), "rentee@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByText("Rentee Dashboard")).toBeInTheDocument();
    expect(loginWithBackendMock).toHaveBeenCalledWith("rentee@example.com", "password123");
    expect(toastSuccess).toHaveBeenCalledWith("Signed in successfully");
    expect(toastError).not.toHaveBeenCalled();
  });

  it("redirects according to the backend-authenticated role instead of the requested mode", async () => {
    const user = userEvent.setup();
    renderLoginPage("/login?mode=list");

    loginWithBackendMock.mockResolvedValue({
      id: "rentee_login_test",
      email: "rentee@example.com",
      name: "Rentee Login",
      role: "rentee",
      createdAt: "2026-03-22T10:00:00Z",
    });

    await user.type(screen.getByLabelText("Email"), "rentee@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByText("Rentee Dashboard")).toBeInTheDocument();
    expect(loginWithBackendMock).toHaveBeenCalledWith("rentee@example.com", "password123");
    expect(toastSuccess).toHaveBeenCalledWith("Signed in successfully");
    expect(toastError).not.toHaveBeenCalled();
  });

  it("redirects admin users to the admin dashboard after sign in", async () => {
    const user = userEvent.setup();
    renderLoginPage("/login?mode=rent");

    loginWithBackendMock.mockResolvedValue({
      id: "admin_login_test",
      email: "admin@roadeo.ca",
      name: "Admin User",
      role: "admin",
      createdAt: "2026-03-22T10:00:00Z",
    });

    await user.type(screen.getByLabelText("Email"), "admin@roadeo.ca");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByText("Admin Dashboard")).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith("Signed in successfully");
  });

  it("renders backend auth failures in the existing inline error area", async () => {
    const user = userEvent.setup();
    renderLoginPage("/login?mode=rent");

    loginWithBackendMock.mockRejectedValue(
      new MockAuthServiceError("Invalid email or password", 401, "INVALID_CREDENTIALS"),
    );

    expect(
      screen.getByText(/Access your account to manage listings and booking requests\./i)
    ).toBeInTheDocument();
  });

  it("calls login on submit in rent mode with rentee role", async () => {
    mockLogin.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "test@test.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith(
        "test@test.com",
        "password123",
        "rentee"
      );
    });

    expect(toast.success).toHaveBeenCalledWith("Signed in successfully");
  });

  it("calls login on submit in list mode with renter role", async () => {
    mockSearchParams = new URLSearchParams("mode=list");
    mockLogin.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "owner@test.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith(
        "owner@test.com",
        "password123",
        "renter"
      );
    });
  });

  it("shows an error when login fails with a message", async () => {
    mockLogin.mockResolvedValue({
      success: false,
      error: "Invalid credentials",
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "wrong@test.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "wrongpass" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }));

    expect(await screen.findByText(/Invalid credentials/i)).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Invalid credentials");
  });

  it("falls back to generic error text when login fails without a message", async () => {
    mockLogin.mockResolvedValue({ success: false });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "test@test.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }));

    expect(await screen.findByText(/Login failed/i)).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Login failed");
  });

  it("shows loading text while login request is pending", async () => {
    let resolveLogin: (value: { success: boolean; error?: string }) => void = () => {};
    mockLogin.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        })
    );

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: "test@test.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }));

    expect(
      screen.getByRole("button", { name: /Signing in\.\.\./i })
    ).toBeDisabled();

    resolveLogin({ success: true });

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalled();
    });
  });

  it("updates search params when switching modes", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /List a car/i }));

    expect(mockSetSearchParams).toHaveBeenCalled();
    const firstArg = mockSetSearchParams.mock.calls[0][0] as URLSearchParams;
    expect(firstArg.get("mode")).toBe("list");
  });

  it("renders the create account link", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    const link = screen.getByRole("link", { name: /Create one/i });
    expect(link).toHaveAttribute("href", "/register");
  });

  it("redirects authenticated renter users to renter dashboard", async () => {
    mockUseAuth.mockReturnValue({
      login: mockLogin,
      isAuthenticated: true,
      user: { role: "renter" },
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/renter/dashboard", {
        replace: true,
      });
    });
  });

  it("redirects authenticated rentee users to rentee dashboard", async () => {
    mockUseAuth.mockReturnValue({
      login: mockLogin,
      isAuthenticated: true,
      user: { role: "rentee" },
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/rentee/dashboard", {
        replace: true,
      });
    });
  });
});