import { RoutePlaceholder } from "./RoutePlaceholder";

export function CarSearch() {
  return (
    <RoutePlaceholder
      section="Rentee Flow"
      title="Car Search"
      routePath="/rentee/search"
      summary="Search results page for matching vehicles, ready for filters, sort controls, and compatibility messaging."
      checkpoints={[
        "Connect current filters to service-backed inventory results.",
        "Add sorting, filtering, empty states, and compatibility signals.",
        "Let users drill into a specific vehicle detail route.",
      ]}
      links={[
        { label: "Open a vehicle", to: "/rentee/car/1" },
        { label: "Edit trip details", to: "/rentee/trip-details" },
        { label: "View trips", to: "/rentee/trips" },
      ]}
    />
  );
}
