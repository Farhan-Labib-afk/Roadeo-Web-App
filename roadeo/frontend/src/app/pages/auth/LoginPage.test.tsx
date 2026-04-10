import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../context/AuthContext";
import { LoginPage } from "./LoginPage";

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  logoutFromBackendStorageMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => {
  class MockAuthServiceError extends Error {
    status: number;
    code: string;

    constructor(message: string, status: number, code: string) {
      super(message);
      this.name = "AuthServiceError";
      this.status = status;
      this.code = code;
    }
  }

  return {
    MockAuthServiceError,
    fetchCurrentUserMock: vi.fn(),
    loginWithBackendMock: vi.fn(),
    registerWithBackendMock: vi.fn(),
    logoutFromBackendStorageMock: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
  };
});

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccess,
    error: toastError,
  },
}));

vi.mock("../../services/authService", () => ({
  AuthServiceError: MockAuthServiceError,
  fetchCurrentUser: fetchCurrentUserMock,
  loginWithBackend: loginWithBackendMock,
  registerWithBackend: registerWithBackendMock,
  logoutFromBackendStorage: logoutFromBackendStorageMock,
  logoutFromBackend: vi.fn().mockResolvedValue(undefined),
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
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    logoutFromBackendStorageMock.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    localStorage.clear();
    sessionStorage.clear();

    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
  });

  it("renders the rent sign-in screen by default", () => {
    renderLoginPage();

    expect(screen.getByRole("heading", { name: "Sign In" })).toBeInTheDocument();
    expect(
      screen.getByText("Access your account to browse and request trips."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rent a car" })).toBeInTheDocument();
  });

  it("switches helper copy when list mode is selected", async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.click(screen.getByRole("button", { name: "List a car" }));

    expect(
      screen.getByText("Access your account to manage listings and booking requests."),
    ).toBeInTheDocument();
  });

  it("signs in through the backend auth service for the rentee flow", async () => {
    const user = userEvent.setup();
    renderLoginPage("/login?mode=rent");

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

    await user.type(screen.getByLabelText("Email"), "rentee@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith("Invalid email or password");
  });

  it("fills the seeded demo credentials with one tap", async () => {
    const user = userEvent.setup();
    renderLoginPage("/login?mode=rent");

    await user.click(screen.getByRole("button", { name: /Admin demo/i }));

    expect(screen.getByLabelText("Email")).toHaveValue("admin@roadeo.ca");
    expect(screen.getByLabelText("Password")).toHaveValue("password123");
  });

  it("switches to owner mode when the owner demo account is selected", async () => {
    const user = userEvent.setup();
    renderLoginPage("/login?mode=rent");

    await user.click(screen.getByRole("button", { name: /Owner demo/i }));

    expect(
      screen.getByText("Access your account to manage listings and booking requests."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("sarah@example.com");
    expect(screen.getByLabelText("Password")).toHaveValue("password123");
  });
});
