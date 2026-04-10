import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { Root } from "./Root";

const mockUseLocation = vi.fn();

vi.mock("react-router", () => ({
  useLocation: () => mockUseLocation(),
  Outlet: () => <div data-testid="outlet">Outlet Content</div>,
}));

vi.mock("./components/ConnectivityNotice", () => ({
  ConnectivityNotice: () => <div data-testid="connectivity-notice">Connectivity Notice</div>,
}));

describe("Root", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders connectivity notice on auth routes", () => {
    mockUseLocation.mockReturnValue({ pathname: "/login" });

    render(<Root />);

    expect(screen.getByTestId("connectivity-notice")).toBeInTheDocument();
    expect(screen.getByTestId("outlet")).toBeInTheDocument();
  });

  it("renders connectivity notice on register route", () => {
    mockUseLocation.mockReturnValue({ pathname: "/register" });

    render(<Root />);

    expect(screen.getByTestId("connectivity-notice")).toBeInTheDocument();
    expect(screen.getByTestId("outlet")).toBeInTheDocument();
  });

  it("renders outlet content on auth routes", () => {
    mockUseLocation.mockReturnValue({ pathname: "/login" });

    render(<Root />);

    expect(screen.getByText("Outlet Content")).toBeInTheDocument();
  });

  it("renders outlet content on non-auth routes", () => {
    mockUseLocation.mockReturnValue({ pathname: "/rentee/search" });

    render(<Root />);

    expect(screen.getByText("Outlet Content")).toBeInTheDocument();
  });

  it("uses auth layout for /login", () => {
    mockUseLocation.mockReturnValue({ pathname: "/login" });

    const { container } = render(<Root />);

    expect(container.querySelector("main")).toBeInTheDocument();
  });

  it("uses auth layout for /register", () => {
    mockUseLocation.mockReturnValue({ pathname: "/register" });

    const { container } = render(<Root />);

    expect(container.querySelector("main")).toBeInTheDocument();
  });

  it("does not use auth main layout for non-auth routes", () => {
    mockUseLocation.mockReturnValue({ pathname: "/renter/dashboard" });

    const { container } = render(<Root />);

    expect(container.querySelector("main")).not.toBeInTheDocument();
  });

  it("renders non-auth layout for regular routes", () => {
    mockUseLocation.mockReturnValue({ pathname: "/renter/dashboard" });

    render(<Root />);

    expect(screen.getByTestId("connectivity-notice")).toBeInTheDocument();
    expect(screen.getByTestId("outlet")).toBeInTheDocument();
  });

  it("treats paths other than exact /login and /register as non-auth routes", () => {
    mockUseLocation.mockReturnValue({ pathname: "/login/help" });

    const { container } = render(<Root />);

    expect(container.querySelector("main")).not.toBeInTheDocument();
    expect(screen.getByTestId("outlet")).toBeInTheDocument();
  });

  it("treats root path as a non-auth route", () => {
    mockUseLocation.mockReturnValue({ pathname: "/" });

    const { container } = render(<Root />);

    expect(container.querySelector("main")).not.toBeInTheDocument();
    expect(screen.getByTestId("connectivity-notice")).toBeInTheDocument();
  });
});