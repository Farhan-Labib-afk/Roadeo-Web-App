import { RoutePlaceholder } from "./RoutePlaceholder";

export function TripDetailsFilters() {
  return (
    <RoutePlaceholder
      section="Rentee Flow"
      title="Trip Details Filters"
      routePath="/rentee/trip-details"
      summary="Detailed trip setup page where the user defines dates, location, passengers, and cargo needs before searching."
      checkpoints={[
        "Capture the trip inputs needed to drive search results.",
        "Persist filter state so users can move back and forth safely.",
        "Push usable route state or params into the search page.",
      ]}
      links={[
        { label: "Go to search", to: "/rentee/search" },
        { label: "Back to dashboard", to: "/rentee/dashboard" },
      ]}
    />
  );
}
