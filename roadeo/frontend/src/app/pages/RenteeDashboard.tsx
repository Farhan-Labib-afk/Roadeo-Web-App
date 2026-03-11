import { RoutePlaceholder } from "./RoutePlaceholder";

export function RenteeDashboard() {
  return (
    <RoutePlaceholder
      section="Rentee Flow"
      title="Rentee Dashboard"
      routePath="/rentee/dashboard"
      summary="Starting point for the rentee flow, where trip planning begins before the user moves into detailed filters and search."
      checkpoints={[
        "Show the main trip-planning entry point and saved context areas.",
        "Guide the user toward trip details and search preparation.",
        "Leave room for recent trips and personalized suggestions later.",
      ]}
      links={[
        { label: "Open trip details", to: "/rentee/trip-details" },
        { label: "View trips", to: "/rentee/trips" },
        { label: "Open profile", to: "/rentee/profile" },
      ]}
    />
  );
}
