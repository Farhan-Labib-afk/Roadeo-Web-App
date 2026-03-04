import { RoutePlaceholder } from "./RoutePlaceholder";

export function NewListing() {
  return (
    <RoutePlaceholder
      section="Renter Flow"
      title="New Listing"
      routePath="/renter/listings/new, /owner/listings/new, and /renter/listings/edit/:id"
      summary="Shared create-and-edit listing form that will support both new inventory and existing listing updates."
      checkpoints={[
        "Build one form layout that supports create and edit modes cleanly.",
        "Capture pricing, specs, availability, and supporting media inputs.",
        "Persist saved changes back into local state or storage later.",
      ]}
      links={[
        { label: "Back to listings", to: "/renter/listings" },
        { label: "View bookings", to: "/renter/bookings" },
        { label: "Owner entry route", to: "/owner/listings/new" },
      ]}
    />
  );
}
