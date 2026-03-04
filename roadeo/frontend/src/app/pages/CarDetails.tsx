import { RoutePlaceholder } from "./RoutePlaceholder";

export function CarDetails() {
  return (
    <RoutePlaceholder
      section="Shared Vehicle Detail"
      title="Car Details"
      routePath="/rentee/car/:id and /renter/car/:id"
      summary="Shared vehicle detail screen used by both the browse flow and owner-side listing views."
      checkpoints={[
        "Read the vehicle id from route params and load the correct record.",
        "Show pricing, specs, photos, and action buttons for the active flow.",
        "Handle invalid or missing ids without crashing the route.",
      ]}
      links={[
        { label: "Back to search", to: "/rentee/search" },
        { label: "Open listings", to: "/renter/listings" },
        { label: "Open bookings", to: "/renter/bookings" },
      ]}
    />
  );
}
