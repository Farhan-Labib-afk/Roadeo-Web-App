import { RoutePlaceholder } from "./RoutePlaceholder";

export function OwnerLanding() {
  return (
    <RoutePlaceholder
      section="Public Entry"
      title="Owner Landing"
      routePath="/owner"
      summary="Owner-focused landing page that explains the listing flow, value proposition, and how hosts move into creating inventory."
      checkpoints={[
        "Add owner-oriented messaging, earnings framing, and trust content.",
        "Connect this page to registration and listing creation flows.",
        "Keep the owner path distinct from the guest landing experience.",
      ]}
      links={[
        { label: "Back to landing", to: "/" },
        { label: "Open register", to: "/register" },
        { label: "Open listing form", to: "/owner/listings/new" },
      ]}
    />
  );
}
