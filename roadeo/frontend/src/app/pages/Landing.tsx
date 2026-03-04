import { RoutePlaceholder } from "./RoutePlaceholder";

export function Landing() {
  return (
    <RoutePlaceholder
      section="Public Entry"
      title="Landing"
      routePath="/"
      summary="Guest-facing landing page for people exploring the car rental marketplace before they commit to either renting or listing."
      checkpoints={[
        "Build the hero, trust signals, and search-entry messaging.",
        "Link cleanly into guest, owner, login, and registration paths.",
        "Match the high-level public structure used by the reference app.",
      ]}
      links={[
        { label: "View owner landing", to: "/owner" },
        { label: "Open login", to: "/login" },
        { label: "Open register", to: "/register" },
      ]}
    />
  );
}
