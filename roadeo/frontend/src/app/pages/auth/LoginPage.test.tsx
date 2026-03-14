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

  it("allows empty credentials for the rentee flow", async () => {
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
  });
});
