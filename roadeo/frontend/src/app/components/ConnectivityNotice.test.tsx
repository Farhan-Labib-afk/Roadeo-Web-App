import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ConnectivityNotice } from "./ConnectivityNotice";

const mockUseOnlineStatus = vi.fn();

vi.mock("../hooks/useOnlineStatus", () => ({
  useOnlineStatus: () => mockUseOnlineStatus(),
}));

describe("ConnectivityNotice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders nothing when online and not just reconnected", () => {
    mockUseOnlineStatus.mockReturnValue({
      isOnline: true,
      hasJustReconnected: false,
    });

    const { container } = render(<ConnectivityNotice />);

    expect(container.firstChild).toBeNull();
  });

  it("renders offline notice when offline", () => {
    mockUseOnlineStatus.mockReturnValue({
      isOnline: false,
      hasJustReconnected: false,
    });

    render(<ConnectivityNotice />);

    expect(screen.getByText(/Offline mode active/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Your account stays remembered/i)
    ).toBeInTheDocument();

    // Accessibility
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("renders recovery notice when just reconnected", () => {
    mockUseOnlineStatus.mockReturnValue({
      isOnline: true,
      hasJustReconnected: true,
    });

    render(<ConnectivityNotice />);

    expect(screen.getByText(/Back online/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Your session stays recognized/i)
    ).toBeInTheDocument();
  });

  it("applies offline styles when offline", () => {
    mockUseOnlineStatus.mockReturnValue({
      isOnline: false,
      hasJustReconnected: false,
    });

    render(<ConnectivityNotice />);

    const container = screen.getByRole("status").firstChild as HTMLElement;

    expect(container.className).toMatch(/bg-\[#121417\]/);
  });

  it("applies recovered styles when reconnected", () => {
    mockUseOnlineStatus.mockReturnValue({
      isOnline: true,
      hasJustReconnected: true,
    });

    render(<ConnectivityNotice />);

    const container = screen.getByRole("status").firstChild as HTMLElement;

    expect(container.className).toMatch(/emerald/);
  });

  it("renders an icon in offline mode", () => {
    mockUseOnlineStatus.mockReturnValue({
      isOnline: false,
      hasJustReconnected: false,
    });

    const { container } = render(<ConnectivityNotice />);

    // lucide icons render as svg
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("renders an icon in recovered mode", () => {
    mockUseOnlineStatus.mockReturnValue({
      isOnline: true,
      hasJustReconnected: true,
    });

    const { container } = render(<ConnectivityNotice />);

    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("prioritizes recovered UI if both flags are true", () => {
    mockUseOnlineStatus.mockReturnValue({
      isOnline: true,
      hasJustReconnected: true,
    });

    render(<ConnectivityNotice />);

    expect(screen.getByText(/Back online/i)).toBeInTheDocument();
  });

  it("matches snapshot for offline state", () => {
    mockUseOnlineStatus.mockReturnValue({
      isOnline: false,
      hasJustReconnected: false,
    });

    const { container } = render(<ConnectivityNotice />);
    expect(container).toMatchSnapshot();
  });
});