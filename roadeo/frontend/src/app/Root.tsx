import { NavLink, Outlet } from "react-router";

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
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
                Roadeo Frontend
              </p>
              <p className="text-3xl font-medium md:text-4xl">Global Styles and Route Skeleton</p>
              <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
                The shared style foundation is in place, and the full renter and rentee route
                map is connected with focused placeholder pages for each major flow.
              </p>
            </div>
            <div className="max-w-md rounded-3xl border border-border bg-muted p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
                Build Approach
              </p>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                This frontend is being built from scratch and uses the reference app only to
                mirror structure, route coverage, and flow sequence.
              </p>
            </div>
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
