import { RoutePlaceholder } from "./RoutePlaceholder";

export function Register() {
  return (
    <RoutePlaceholder
      section="Authentication"
      title="Register"
      routePath="/register"
      summary="New account creation page for both roles, ready for form fields and local session wiring."
      checkpoints={[
        "Capture user identity, contact details, and role intent.",
        "Validate required fields before attempting account creation.",
        "Hand successful registration into the shared auth flow.",
      ]}
      links={[
        { label: "Go to login", to: "/login" },
        { label: "Preview owner landing", to: "/owner" },
        { label: "Back to landing", to: "/" },
      ]}
    />
  );
}
