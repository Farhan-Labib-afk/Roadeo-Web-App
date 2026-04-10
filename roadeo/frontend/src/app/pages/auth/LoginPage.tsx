import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Car, ShieldCheck, Eye, EyeClosed } from "lucide-react";
import { useAuth } from "../../context/authShared";

type LoginMode = "rent" | "list";
type DemoAccount = {
  label: string;
  hint: string;
  email: string;
  password: string;
  mode: LoginMode;
};

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: "Admin demo",
    hint: "Moderation and platform health",
    email: "admin@roadeo.ca",
    password: "password123",
    mode: "rent",
  },
  {
    label: "Owner demo",
    hint: "Listings and booking requests",
    email: "sarah@example.com",
    password: "password123",
    mode: "list",
  },
  {
    label: "Renter demo",
    hint: "Search, request, and message",
    email: "alex@example.com",
    password: "password123",
    mode: "rent",
  },
];

function modeFromQuery(value: string | null): LoginMode {
  return value === "list" ? "list" : "rent";
}

function sessionRoleForMode(mode: LoginMode): "renter" | "rentee" {
  return mode === "list" ? "renter" : "rentee";
}

export function LoginPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { login, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const loginMode = modeFromQuery(searchParams.get("mode"));

  useEffect(() => {
    if (!isAuthenticated || !user) {
      return;
    }
    navigate(
      user.role === "renter"
        ? "/renter/dashboard"
        : user.role === "admin"
          ? "/admin/dashboard"
          : "/rentee/dashboard",
      { replace: true },
    );
  }, [isAuthenticated, navigate, user]);

  const onModeSelect = (mode: LoginMode) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("mode", mode);
    setSearchParams(nextParams, { replace: true });
  };

  const fillDemoAccount = (account: DemoAccount) => {
    setEmail(account.email);
    setPassword(account.password);
    setError("");
    onModeSelect(account.mode);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await login(email, password, sessionRoleForMode(loginMode));

      if (result.success) {
        toast.success("Signed in successfully");
        return;
      }

      const message = result.error || "Login failed";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-[2rem] border border-[#20242A]/12 bg-[#F4EFE8] text-[#121417] shadow-[0_24px_70px_rgba(18,20,23,0.14)] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]">
      <div className="grid min-h-[680px] lg:grid-cols-2">
        <aside className="relative hidden min-h-[680px] overflow-hidden bg-[#121417] text-[#F4EFE8] lg:flex lg:flex-col lg:justify-between lg:p-10">
          <img
            src="https://images.unsplash.com/photo-1493238792000-8113da705763?auto=format&fit=crop&w=1400&q=80"
            alt="Premium car interior"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#121417]/92 via-[#121417]/64 to-[#121417]/44" />

          <div className="relative">
            <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs uppercase tracking-[0.14em]">
              <Car className="size-4" />
              Roadeo
            </div>
            <h1 className="mb-4 text-4xl font-semibold leading-tight">
              Welcome back to
              <br />
              your next drive.
            </h1>
            <p className="max-w-sm text-sm leading-6 text-[#F4EFE8]/82">
              Sign in to browse local vehicles, request trips, and manage your activity in one place.
            </p>
          </div>

          <div className="relative rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur">
            <p className="text-xs uppercase tracking-[0.14em] text-[#F4EFE8]/70">Trust Snapshot</p>
            <p className="mt-1 text-lg font-semibold">500+ cars nearby</p>
            <p className="text-sm text-[#F4EFE8]/75">Most owners reply in under 15 minutes.</p>
          </div>
        </aside>

        <section className="relative p-6 sm:p-10">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gradient-to-br from-[#D85C2F]/18 to-transparent blur-2xl" />

          <div className="mb-6">
            <div className="mb-6 grid grid-cols-2 rounded-full border border-[#2C2F33]/14 bg-[#FFF7EF] p-1">
              <button
                type="button"
                onClick={() => onModeSelect("rent")}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                  loginMode === "rent"
                    ? "bg-[#121417] text-[#F4EFE8]"
                    : "text-[#2C2F33]/72 hover:text-[#121417]"
                }`}
              >
                Rent a car
              </button>
              <button
                type="button"
                onClick={() => onModeSelect("list")}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                  loginMode === "list"
                    ? "bg-[#121417] text-[#F4EFE8]"
                    : "text-[#2C2F33]/72 hover:text-[#121417]"
                }`}
              >
                List a car
              </button>
            </div>

            <h2 className="text-3xl font-semibold text-[#121417]">Sign In</h2>
            <p className="mt-2 text-sm text-[#2C2F33]/72">
              {loginMode === "rent"
                ? "Access your account to browse and request trips."
                : "Access your account to manage listings and booking requests."}
            </p>
          </div>

          <div className="mb-6 rounded-2xl border border-[#2C2F33]/10 bg-[#FFF7EF] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#121417]">Quick demo access</p>
                <p className="mt-1 text-xs text-[#2C2F33]/72">
                  One tap fills a seeded account and the correct demo password.
                </p>
              </div>
              <p className="text-xs font-medium text-[#D85C2F]">Password: password123</p>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.label}
                  type="button"
                  onClick={() => fillDemoAccount(account)}
                  className="group rounded-2xl border border-[#2C2F33]/10 bg-white/70 px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D85C2F]/45 hover:bg-white hover:shadow-[0_12px_28px_rgba(18,20,23,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D85C2F]/40"
                >
                  <p className="text-sm font-semibold text-[#121417] transition-colors group-hover:text-[#D85C2F]">
                    {account.label}
                  </p>
                  <p className="mt-1 text-xs text-[#2C2F33]/70">{account.hint}</p>
                  <p className="mt-2 text-xs text-[#2C2F33]/55">{account.email}</p>
                </button>
              ))}
            </div>
          </div>

          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            ) : null}

            <div className="space-y-2">
              <label htmlFor="login-email" className="text-sm font-medium text-[#121417]">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                className="h-11 w-full rounded-xl border border-[#2C2F33]/20 bg-[#FFF7EF] px-4 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/55 focus:border-[#D85C2F]"
              />
            </div>

            <div className="relative">
            <label htmlFor="login-password" className="text-sm font-medium text-[#121417]">
                Password
              </label>
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="********"
                className="h-11 w-full rounded-xl border border-[#2C2F33]/20 bg-[#FFF7EF] px-4 pr-10 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/55 focus:border-[#D85C2F]"
              />

              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-9 -translate-y-1/40 text-[#2C2F33]/60 hover:text-[#121417]"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeClosed className="size-5" />
                ) : (
                  <Eye className="size-5" />
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-full bg-[#121417] text-sm font-semibold text-[#F4EFE8] transition-colors hover:bg-[#D85C2F] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="mt-6 text-center text-sm">
            <p className="text-[#2C2F33]/76">
              No account yet?{" "}
              <Link to="/register" className="font-medium text-[#D85C2F] hover:underline">
                Create one
              </Link>
            </p>
          </div>

          <div className="mt-6 rounded-xl border border-[#2C2F33]/10 bg-[#FFF7EF] p-4">
            <div className="flex items-start gap-2.5">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#D85C2F]/14 text-[#D85C2F]">
                <ShieldCheck className="size-4" />
              </span>
              <div>
                <p className="text-sm font-medium text-[#121417]">Secure sign-in</p>
                <p className="mt-1 text-xs text-[#2C2F33]/72">
                  Trips, profile preferences, and listing actions stay linked to this account.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
