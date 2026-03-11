import { RoutePlaceholder } from "./RoutePlaceholder";

export function RenterBookings() {
  return (
    <RoutePlaceholder
      section="Renter Flow"
      title="Renter Bookings"
      routePath="/renter/bookings"
      summary="Owner-side bookings page for reviewing upcoming, pending, and completed reservations."
      checkpoints={[
        "Show booking status, timing, and listing context for each reservation.",
        "Provide room for approval, rejection, and follow-up actions.",
        "Link into related messages and listing details where needed.",
      ]}
      links={[
        { label: "Back to dashboard", to: "/renter/dashboard" },
        { label: "Open messages", to: "/renter/messages" },
        { label: "Open listings", to: "/renter/listings" },
      ]}
    />
  );
}
