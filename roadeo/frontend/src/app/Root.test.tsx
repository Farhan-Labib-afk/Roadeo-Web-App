import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { Root } from "./Root";

const mockUseLocation = vi.fn();

vi.mock("react-router", () => ({
  useLocation: () => mockUseLocation(),
  Outlet: () => <div data-testid="outlet">Outlet Content</div>,
}));

vi.mock("./components/ConnectivityNotice", () => ({
  ConnectivityNotice: () => (
    <div data-testid="connectivity-notice">Connectivity Notice</div>
  ),
}));

describe("Root", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function renderWithPath(pathname: string) {
    mockUseLocation.mockReturnValue({ pathname });
    return render(<Root />);
  }

  it("renders connectivity notice on /login", () => {
    renderWithPath("/login");

    expect(screen.getByTestId("connectivity-notice")).toBeInTheDocument();
  });

  it("renders connectivity notice on /register", () => {
    renderWithPath("/register");

    expect(screen.getByTestId("connectivity-notice")).toBeInTheDocument();
  });

  it("renders connectivity notice on non-auth routes", () => {
    renderWithPath("/renter/dashboard");

    expect(screen.getByTestId("connectivity-notice")).toBeInTheDocument();
  });

  it("renders outlet on /login", () => {
    renderWithPath("/login");

    expect(screen.getByTestId("outlet")).toBeInTheDocument();
    expect(screen.getByText("Outlet Content")).toBeInTheDocument();
  });

  it("renders outlet on /register", () => {
    renderWithPath("/register");

    expect(screen.getByTestId("outlet")).toBeInTheDocument();
    expect(screen.getByText("Outlet Content")).toBeInTheDocument();
  });

  it("renders outlet on regular routes", () => {
    renderWithPath("/rentee/search");

    expect(screen.getByTestId("outlet")).toBeInTheDocument();
    expect(screen.getByText("Outlet Content")).toBeInTheDocument();
  });

  it("uses auth layout for /login", () => {
    const { container } = renderWithPath("/login");

    expect(container.querySelector("main")).toBeInTheDocument();
  });

  it("uses auth layout for /register", () => {
    const { container } = renderWithPath("/register");

    expect(container.querySelector("main")).toBeInTheDocument();
  });

  it("does not use auth main layout for /", () => {
    const { container } = renderWithPath("/");

    expect(container.querySelector("main")).not.toBeInTheDocument();
  });

  it("does not use auth main layout for non-auth routes", () => {
    const { container } = renderWithPath("/renter/dashboard");

    expect(container.querySelector("main")).not.toBeInTheDocument();
  });

  it("treats /login/help as a non-auth route", () => {
    const { container } = renderWithPath("/login/help");

    expect(container.querySelector("main")).not.toBeInTheDocument();
    expect(screen.getByTestId("outlet")).toBeInTheDocument();
  });

  it("treats /register/step-2 as a non-auth route", () => {
    const { container } = renderWithPath("/register/step-2");

    expect(container.querySelector("main")).not.toBeInTheDocument();
    expect(screen.getByTestId("outlet")).toBeInTheDocument();
  });

  it("treats /login/ with trailing slash as a non-auth route", () => {
    const { container } = renderWithPath("/login/");

    expect(container.querySelector("main")).not.toBeInTheDocument();
  });

  it("treats /register/ with trailing slash as a non-auth route", () => {
    const { container } = renderWithPath("/register/");

    expect(container.querySelector("main")).not.toBeInTheDocument();
  });

  it("renders auth route wrapper div for /login", () => {
    const { container } = renderWithPath("/login");

    const wrappers = container.querySelectorAll("div.min-h-screen");
    expect(wrappers.length).toBeGreaterThan(0);
  });

  it("renders non-auth wrapper div for regular routes", () => {
    const { container } = renderWithPath("/owner");

    const wrappers = container.querySelectorAll("div.min-h-screen");
    expect(wrappers.length).toBeGreaterThan(0);
  });

  it("keeps connectivity notice visible alongside outlet on auth routes", () => {
    renderWithPath("/login");

    expect(screen.getByTestId("connectivity-notice")).toBeInTheDocument();
    expect(screen.getByTestId("outlet")).toBeInTheDocument();
  });

  it("keeps connectivity notice visible alongside outlet on non-auth routes", () => {
    renderWithPath("/rentee/trips");

    expect(screen.getByTestId("connectivity-notice")).toBeInTheDocument();
    expect(screen.getByTestId("outlet")).toBeInTheDocument();
  });

  it("matches auth layout only for exact /login", () => {
    const { container } = renderWithPath("/login-reset");

    expect(container.querySelector("main")).not.toBeInTheDocument();
  });

  it("matches auth layout only for exact /register", () => {
    const { container } = renderWithPath("/register-now");

    expect(container.querySelector("main")).not.toBeInTheDocument();
  });
});