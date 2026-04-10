import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, it, expect } from "vitest";
import { RoutePlaceholder } from "./RoutePlaceholder";

describe("RoutePlaceholder", () => {
  const baseProps = {
    section: "Renter",
    title: "Trips Page",
    routePath: "/renter/trips",
    summary: "Manage current and past trips from one place.",
    checkpoints: [
      "Route renders through the shared shell.",
      "Navigation is wired correctly.",
      "Feature-specific work can be added next.",
    ],
  };

  function renderComponent(
    props: Partial<React.ComponentProps<typeof RoutePlaceholder>> = {}
  ) {
    return render(
      <MemoryRouter>
        <RoutePlaceholder {...baseProps} {...props} />
      </MemoryRouter>
    );
  }

  it("renders the section label", () => {
    renderComponent();
    expect(screen.getByText("Renter")).toBeInTheDocument();
  });

  it("renders the title as a heading", () => {
    renderComponent();
    expect(
      screen.getByRole("heading", { name: "Trips Page" })
    ).toBeInTheDocument();
  });

  it("renders the summary text", () => {
    renderComponent();
    expect(
      screen.getByText("Manage current and past trips from one place.")
    ).toBeInTheDocument();
  });

  it("renders the route path badge", () => {
    renderComponent();
    expect(screen.getByText("/renter/trips")).toBeInTheDocument();
  });

  it("renders the Placeholder Route section label", () => {
    renderComponent();
    expect(screen.getByText("Placeholder Route")).toBeInTheDocument();
  });

  it("renders the Route Checks section label", () => {
    renderComponent();
    expect(screen.getByText("Route Checks")).toBeInTheDocument();
  });

  it("renders all checkpoints", () => {
    renderComponent();

    expect(
      screen.getByText("Route renders through the shared shell.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Navigation is wired correctly.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Feature-specific work can be added next.")
    ).toBeInTheDocument();
  });

  it("renders the correct number of checkpoints", () => {
    renderComponent();

    expect(
      screen.getAllByText((content) =>
        [
          "Route renders through the shared shell.",
          "Navigation is wired correctly.",
          "Feature-specific work can be added next.",
        ].includes(content)
      )
    ).toHaveLength(3);
  });

  it("renders numbered markers for each checkpoint", () => {
    renderComponent();

    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("renders numbered markers in sequence for a different checkpoint count", () => {
    renderComponent({
      checkpoints: ["First", "Second", "Third", "Fourth"],
    });

    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  it("renders the route checks helper copy", () => {
    renderComponent();

    expect(
      screen.getByText(
        /This route now renders through the shared shell and is ready for feature-specific implementation/i
      )
    ).toBeInTheDocument();
  });

  it("shows fallback text when links are not provided", () => {
    renderComponent();

    expect(
      screen.getByText("No adjacent routes are linked from this placeholder yet.")
    ).toBeInTheDocument();
  });

  it("shows fallback text when links is an empty array", () => {
    renderComponent({ links: [] });

    expect(
      screen.getByText("No adjacent routes are linked from this placeholder yet.")
    ).toBeInTheDocument();
  });

  it("does not show fallback text when links are provided", () => {
    renderComponent({
      links: [{ label: "Go to dashboard", to: "/renter/dashboard" }],
    });

    expect(
      screen.queryByText("No adjacent routes are linked from this placeholder yet.")
    ).not.toBeInTheDocument();
  });

  it("renders one link correctly", () => {
    renderComponent({
      links: [{ label: "Go to dashboard", to: "/renter/dashboard" }],
    });

    const link = screen.getByRole("link", { name: "Go to dashboard" });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "/renter/dashboard");
  });

  it("renders multiple links correctly", () => {
    renderComponent({
      links: [
        { label: "Go to dashboard", to: "/renter/dashboard" },
        { label: "Go to listings", to: "/renter/listings" },
        { label: "Go to bookings", to: "/renter/bookings" },
      ],
    });

    expect(
      screen.getByRole("link", { name: "Go to dashboard" })
    ).toHaveAttribute("href", "/renter/dashboard");
    expect(
      screen.getByRole("link", { name: "Go to listings" })
    ).toHaveAttribute("href", "/renter/listings");
    expect(
      screen.getByRole("link", { name: "Go to bookings" })
    ).toHaveAttribute("href", "/renter/bookings");
  });

  it("renders the correct number of links", () => {
    renderComponent({
      links: [
        { label: "Go to dashboard", to: "/renter/dashboard" },
        { label: "Go to listings", to: "/renter/listings" },
      ],
    });

    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("supports different prop values", () => {
    renderComponent({
      section: "Rentee",
      title: "Search Results",
      routePath: "/rentee/search",
      summary: "Browse matching vehicles for your trip.",
      checkpoints: ["Filters applied.", "Results displayed."],
    });

    expect(screen.getByText("Rentee")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Search Results" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Browse matching vehicles for your trip.")
    ).toBeInTheDocument();
    expect(screen.getByText("/rentee/search")).toBeInTheDocument();
    expect(screen.getByText("Filters applied.")).toBeInTheDocument();
    expect(screen.getByText("Results displayed.")).toBeInTheDocument();
  });

  it("renders correctly with a single checkpoint", () => {
    renderComponent({
      checkpoints: ["Only one step here."],
    });

    expect(screen.getByText("Only one step here.")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("renders correctly with many checkpoints", () => {
    renderComponent({
      checkpoints: [
        "Step one",
        "Step two",
        "Step three",
        "Step four",
        "Step five",
      ],
    });

    expect(screen.getByText("Step one")).toBeInTheDocument();
    expect(screen.getByText("Step five")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
  });

  it("renders link labels exactly as provided", () => {
    renderComponent({
      links: [
        { label: "Open dashboard", to: "/renter/dashboard" },
        { label: "Open messages", to: "/renter/messages" },
      ],
    });

    expect(screen.getByRole("link", { name: "Open dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open messages" })).toBeInTheDocument();
  });

  it("keeps heading and button-style links separate", () => {
    renderComponent({
      links: [{ label: "Trips Page", to: "/renter/trips" }],
    });

    expect(
      screen.getByRole("heading", { name: "Trips Page" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Trips Page" })
    ).toBeInTheDocument();
  });
});