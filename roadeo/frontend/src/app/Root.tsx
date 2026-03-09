import { NavLink, Outlet, useLocation } from "react-router";

const navItems = [
  { label: "Landing", to: "/" },
  { label: "Owner", to: "/owner" },
  { label: "Login", to: "/login" },
  { label: "Register", to: "/register" },
  { label: "Rentee", to: "/rentee/dashboard" },
  { label: "Renter", to: "/renter/dashboard" },
  { label: "Inbox", to: "/rentee/inbox" },
  { label: "Profile", to: "/profile" },
];

export function Root() {
  const { pathname } = useLocation();
  const isAuthRoute = pathname === "/login" || pathname === "/register";
  const isMarketingRoute = pathname === "/" || pathname === "/owner";

  if (isAuthRoute) {
    return (
      <div className="min-h-screen bg-[#F4EFE8] text-foreground">
        <main className="mx-auto flex min-h-screen w-full max-w-6xl items-center px-4 py-8 md:px-8">
          <Outlet />
        </main>
      </div>
    );
  }

  if (isMarketingRoute) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <main>
          <Outlet />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <NavLink to="/" className="text-xl font-semibold tracking-tight">
              Roadeo
            </NavLink>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
              Peer-to-peer car rental
            </p>
          </div>
          <nav className="flex flex-wrap gap-2">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  [
                    "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                  ].join(" ")
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
