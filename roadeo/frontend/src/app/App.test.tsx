import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("./routes", () => ({
  router: {},
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual("react-router");
  return {
    ...actual,
    RouterProvider: () => <div>Router ready</div>,
  };
});

vi.mock("./context/AuthContext", () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("./components/ui/sonner", () => ({
  Toaster: () => <div>Toaster ready</div>,
}));

describe("App", () => {
  it("renders the app shell without unconditionally seeding local mock data", () => {
    render(<App />);

    expect(screen.getByText("Router ready")).toBeInTheDocument();
    expect(screen.getByText("Toaster ready")).toBeInTheDocument();
  });
});
