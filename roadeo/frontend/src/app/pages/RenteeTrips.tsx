import { RoutePlaceholder } from "./RoutePlaceholder";

export function RenteeTrips() {
  return (
    <RoutePlaceholder
      section="Rentee Flow"
      title="Rentee Trips"
      routePath="/rentee/trips"
      summary="Trip history and upcoming bookings page for the rentee side of the application."
      checkpoints={[
        "Display upcoming, active, and completed trip groupings.",
        "Show enough trip metadata to support follow-up actions.",
        "Connect into messaging and vehicle detail views where needed.",
      ]}
      links={[
        { label: "Back to dashboard", to: "/rentee/dashboard" },
        { label: "Open inbox", to: "/rentee/inbox" },
        { label: "Open car details", to: "/rentee/car/1" },
      ]}
    />
  );
}
