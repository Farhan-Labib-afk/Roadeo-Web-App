import { Outlet, useLocation } from "react-router";
import { ConnectivityNotice } from "./components/ConnectivityNotice";

export function Root() {
  const { pathname } = useLocation();
  const isAuthRoute = pathname === "/login" || pathname === "/register";

  // Auth pages use a centered card layout
  if (isAuthRoute) {
    return (
      <div className="min-h-screen bg-[#F4EFE8] text-foreground">
        <ConnectivityNotice />
        <main className="mx-auto flex min-h-screen w-full max-w-6xl items-center px-4 py-8 md:px-8">
          <Outlet />
        </main>
      </div>
    );
  }

  // All other pages manage their own layout, nav bar, and spacing
  return (
    <div className="min-h-screen bg-background text-foreground">
      <ConnectivityNotice />
      <Outlet />
    </div>
  );
}
