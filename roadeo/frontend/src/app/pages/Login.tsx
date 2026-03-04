import { RoutePlaceholder } from "./RoutePlaceholder";

export function Login() {
  return (
    <RoutePlaceholder
      section="Authentication"
      title="Login"
      routePath="/login"
      summary="Shared sign-in page for both renter and rentee users before the auth state layer is connected."
      checkpoints={[
        "Add the email and password form with validation states.",
        "Connect submit to auth context once the shared auth layer is implemented.",
        "Redirect users into the correct role-specific dashboard after success.",
      ]}
      links={[
        { label: "Go to register", to: "/register" },
        { label: "Preview rentee dashboard", to: "/rentee/dashboard" },
        { label: "Preview renter dashboard", to: "/renter/dashboard" },
      ]}
    />
  );
}
