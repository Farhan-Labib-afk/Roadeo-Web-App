import { RoutePlaceholder } from "./RoutePlaceholder";

export function UnifiedProfile() {
  return (
    <RoutePlaceholder
      section="Shared Utility"
      title="Unified Profile"
      routePath="/profile, /rentee/profile, and /renter/profile"
      summary="Shared profile and account settings page that adapts to whichever role is currently active."
      checkpoints={[
        "Present editable profile information and account settings.",
        "Support role-aware sections without duplicating the page.",
        "Keep the route usable from both renter and rentee flows.",
      ]}
      links={[
        { label: "Shared profile route", to: "/profile" },
        { label: "Rentee profile", to: "/rentee/profile" },
        { label: "Renter profile", to: "/renter/profile" },
      ]}
    />
  );
}
