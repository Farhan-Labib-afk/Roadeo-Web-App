import { RoutePlaceholder } from "./RoutePlaceholder";

export function RenterListings() {
  return (
    <RoutePlaceholder
      section="Renter Flow"
      title="Renter Listings"
      routePath="/renter/listings"
      summary="Listing management page for owners to review, create, and edit their active inventory."
      checkpoints={[
        "Show current listings with status, pricing, and quick actions.",
        "Link into both new-listing and edit-listing routes.",
        "Support previewing a listing through the shared car detail page.",
      ]}
      links={[
        { label: "Create listing", to: "/renter/listings/new" },
        { label: "Edit listing", to: "/renter/listings/edit/1" },
        { label: "Preview car details", to: "/renter/car/1" },
      ]}
    />
  );
}
