import { Link } from "react-router";

type PlaceholderLink = {
  label: string;
  to: string;
};

type RoutePlaceholderProps = {
  section: string;
  title: string;
  routePath: string;
  summary: string;
  checkpoints: string[];
  links?: PlaceholderLink[];
};

export function RoutePlaceholder({
  section,
  title,
  routePath,
  summary,
  checkpoints,
  links = [],
}: RoutePlaceholderProps) {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <section className="rounded-3xl border border-border bg-card p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
          {section}
        </p>
        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <h1>{title}</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{summary}</p>
          </div>
          <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
            {routePath}
          </span>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-3xl border border-border bg-card p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
            Placeholder Route
          </p>
          <div className="mt-4 space-y-3">
            {checkpoints.map((item, index) => (
              <div key={item} className="flex gap-3 rounded-2xl bg-muted p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background text-sm font-semibold text-foreground">
                  {index + 1}
                </span>
                <p className="text-sm leading-6 text-muted-foreground">{item}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-card p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
            Route Checks
          </p>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            This route now renders through the shared shell and is ready for feature-specific
            implementation in the next build steps.
          </p>

          {links.length > 0 ? (
            <div className="mt-4 flex flex-col gap-2">
              {links.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="rounded-2xl border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl bg-muted p-4 text-sm leading-6 text-muted-foreground">
              No adjacent routes are linked from this placeholder yet.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
