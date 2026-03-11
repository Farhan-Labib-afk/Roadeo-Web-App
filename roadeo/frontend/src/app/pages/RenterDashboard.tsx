import { RoutePlaceholder } from "./RoutePlaceholder";

export function RenterDashboard() {
  return (
    <RoutePlaceholder
      section="Renter Flow"
      title="Renter Dashboard"
      routePath="/renter/dashboard"
      summary="Owner dashboard overview for inventory, bookings, and activity summaries."
      checkpoints={[
        "Show high-level listing, booking, and action summaries.",
        "Make the next management actions obvious from the first screen.",
        "Reserve room for owner-specific analytics and alerts later.",
      ]}
      links={[
        { label: "Open listings", to: "/renter/listings" },
        { label: "Open bookings", to: "/renter/bookings" },
        { label: "Open profile", to: "/renter/profile" },
      ]}
    />
  );
}
