import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_TOKEN_STORAGE_KEY } from "../../services/authStorage";
import { AuthProvider } from "../../context/AuthContext";
import { RegisterPage } from "./RegisterPage";

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  logoutFromBackendMock,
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
    logoutFromBackendMock: vi.fn(),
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
  logoutFromBackend: logoutFromBackendMock,
}));

function LoginLocation() {
  const location = useLocation();
  return <div>{`${location.pathname}${location.search}`}</div>;
}

function renderRegisterPage() {
  const router = createMemoryRouter(
    [
      { path: "/register", element: <RegisterPage /> },
      { path: "/login", element: <LoginLocation /> },
    ],
    { initialEntries: ["/register"] },
  );

  return render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

describe("RegisterPage", () => {
  beforeEach(() => {
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    logoutFromBackendMock.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    localStorage.clear();
    sessionStorage.clear();

    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );
    logoutFromBackendMock.mockResolvedValue(undefined);
  });

  it("keeps registration on the explicit sign-in flow without auto-login", async () => {
    const user = userEvent.setup();
    registerWithBackendMock.mockResolvedValue(undefined);

    renderRegisterPage();

    await user.type(screen.getByLabelText("Full Name"), "Owner User");
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("radio", { name: /List my car/i }));
    await user.click(screen.getByRole("button", { name: "Create Account" }));

    expect(await screen.findByText("/login?mode=list")).toBeInTheDocument();
    expect(registerWithBackendMock).toHaveBeenCalledWith({
      email: "owner@example.com",
      password: "password123",
      name: "Owner User",
      role: "renter",
      phone: "",
    });
    expect(localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(toastSuccess).toHaveBeenCalledWith("Account created. Please sign in.");
  });

  it("surfaces backend registration errors through the existing inline error UI", async () => {
    const user = userEvent.setup();
    registerWithBackendMock.mockRejectedValue(
      new MockAuthServiceError("An account with this email already exists", 409, "CONFLICT"),
    );

    renderRegisterPage();

    await user.type(screen.getByLabelText("Full Name"), "Existing User");
    await user.type(screen.getByLabelText("Email"), "existing@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Create Account" }));

    expect(
      await screen.findByText("An account with this email already exists"),
    ).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith("An account with this email already exists");
  });
});
