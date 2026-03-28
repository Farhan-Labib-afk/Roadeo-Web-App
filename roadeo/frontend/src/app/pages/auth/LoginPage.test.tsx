import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../context/AuthContext";
import { LoginPage } from "./LoginPage";

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccess,
    error: toastError,
  },
}));

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockLoginSuccess(role: "rentee" | "renter") {
  return jsonResponse({
    token: "test-jwt-token",
    user: { id: "user_1", email: "test@example.com", name: "Test User", role },
  });
}

function mockLoginFailure() {
  return jsonResponse(
    { error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" } },
    401,
  );
}

function renderLoginPage(initialEntry = "/login?mode=rent") {
  const router = createMemoryRouter(
    [
      { path: "/login", element: <LoginPage /> },
      { path: "/rentee/dashboard", element: <div>Rentee Dashboard</div> },
      { path: "/renter/dashboard", element: <div>Renter Dashboard</div> },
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
    toastSuccess.mockClear();
    toastError.mockClear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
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

  /** it("allows empty credentials for the rentee flow", async () => {
    const user = userEvent.setup();
    renderLoginPage("/login?mode=rent");

    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByText("Rentee Dashboard")).toBeInTheDocument();

    const storedUser = JSON.parse(localStorage.getItem("roadeo_user") ?? "{}") as {
      role?: string;
    };

    expect(storedUser.role).toBe("rentee");
    expect(toastSuccess).toHaveBeenCalledWith("Signed in successfully");
    expect(toastError).not.toHaveBeenCalled();
  });

  it("allows empty credentials for the renter flow", async () => {
    const user = userEvent.setup();
    renderLoginPage("/login?mode=list");

    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByText("Renter Dashboard")).toBeInTheDocument();

    const storedUser = JSON.parse(localStorage.getItem("roadeo_user") ?? "{}") as {
      role?: string;
    };

    expect(storedUser.role).toBe("renter");
    expect(toastSuccess).toHaveBeenCalledWith("Signed in successfully");
    expect(toastError).not.toHaveBeenCalled();
  }); **/

  it("redirects to rentee dashboard when backend returns role=rentee", async () => {
  fetchMock
    .mockResolvedValueOnce(jsonResponse({}, 401)) // session check on mount
    .mockResolvedValueOnce(mockLoginSuccess("rentee")); // login

  const user = userEvent.setup();
  renderLoginPage("/login?mode=rent");

  await user.type(screen.getByLabelText(/email/i),    "test@example.com");
  await user.type(screen.getByLabelText(/password/i), "password123");
  await user.click(screen.getByRole("button", { name: "Sign In" }));

  expect(await screen.findByText("Rentee Dashboard")).toBeInTheDocument();
  expect(toastSuccess).toHaveBeenCalledWith("Signed in successfully");
  expect(toastError).not.toHaveBeenCalled();
});

it("redirects to renter dashboard when backend returns role=renter", async () => {
  fetchMock
    .mockResolvedValueOnce(jsonResponse({}, 401)) // session check on mount
    .mockResolvedValueOnce(mockLoginSuccess("renter")); // login

  const user = userEvent.setup();
  renderLoginPage("/login?mode=list");

  await user.type(screen.getByLabelText(/email/i),    "owner@example.com");
  await user.type(screen.getByLabelText(/password/i), "password123");
  await user.click(screen.getByRole("button", { name: "Sign In" }));

  expect(await screen.findByText("Renter Dashboard")).toBeInTheDocument();
  expect(toastSuccess).toHaveBeenCalledWith("Signed in successfully");
  expect(toastError).not.toHaveBeenCalled();
});

it("shows error when backend returns invalid credentials", async () => {
  fetchMock
    .mockResolvedValueOnce(jsonResponse({}, 401)) // session check on mount
    .mockResolvedValueOnce(mockLoginFailure()); // login fails

  const user = userEvent.setup();
  renderLoginPage();

  await user.type(screen.getByLabelText(/email/i),    "wrong@example.com");
  await user.type(screen.getByLabelText(/password/i), "wrongpassword");
  await user.click(screen.getByRole("button", { name: "Sign In" }));

  expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();
  expect(toastError).toHaveBeenCalled();
  expect(toastSuccess).not.toHaveBeenCalled();
  });
}); 
