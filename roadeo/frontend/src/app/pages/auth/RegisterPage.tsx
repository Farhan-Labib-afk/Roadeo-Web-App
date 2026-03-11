import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Car } from "lucide-react";
import { useAuth } from "../../context/authShared";
import type { UserRole } from "../../types";

type RegisterFormState = {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: UserRole;
};

function loginModeFromRole(role: UserRole): "rent" | "list" {
  return role === "renter" ? "list" : "rent";
}

export function RegisterPage() {
  const [formData, setFormData] = useState<RegisterFormState>({
    name: "",
    email: "",
    phone: "",
    password: "",
    role: "rentee",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await register(formData);

      if (result.success) {
        toast.success("Account created. Please sign in.");
        navigate(`/login?mode=${loginModeFromRole(formData.role)}`, { replace: true });
        return;
      }

      const message = result.error || "Registration failed";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-[2rem] border border-[#20242A]/12 bg-[#F4EFE8] text-[#121417] shadow-[0_24px_70px_rgba(18,20,23,0.14)] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]">
      <div className="grid min-h-[720px] lg:grid-cols-2">
        <aside className="relative hidden min-h-[720px] overflow-hidden bg-[#121417] text-[#F4EFE8] lg:flex lg:flex-col lg:justify-between lg:p-10">
          <img
            src="https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=1400&q=80"
            alt="Car on scenic road"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#121417]/90 via-[#121417]/62 to-[#121417]/48" />

          <div className="relative">
            <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs uppercase tracking-[0.14em]">
              <Car className="size-4" />
              Join Roadeo
            </div>
            <h1 className="mb-4 text-4xl font-semibold leading-tight">
              Start your next trip
              <br />
              with confidence.
            </h1>
            <p className="max-w-sm text-sm leading-6 text-[#F4EFE8]/80">
              Create your account to discover nearby cars, request bookings quickly, and connect
              with trusted owners.
            </p>
          </div>

          <div className="relative rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur">
            <p className="text-xs uppercase tracking-[0.14em] text-[#F4EFE8]/70">Booking Flow</p>
            <p className="mt-1 text-lg font-semibold">Search - Request - Drive</p>
            <p className="text-sm text-[#F4EFE8]/75">Clear trip details, transparent pricing, quick approvals.</p>
          </div>
        </aside>

        <section className="relative p-6 sm:p-10">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gradient-to-br from-[#D85C2F]/18 to-transparent blur-2xl" />

          <div className="mb-8">
            <h2 className="text-3xl font-semibold text-[#121417]">Create Account</h2>
            <p className="mt-2 text-sm text-[#2C2F33]/72">
              Set up your profile and get started in minutes.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            ) : null}

            <div className="space-y-2">
              <label htmlFor="register-name" className="text-sm font-medium text-[#121417]">
                Full Name
              </label>
              <input
                id="register-name"
                type="text"
                value={formData.name}
                onChange={(event) => setFormData((current) => ({ ...current, name: event.target.value }))}
                autoComplete="name"
                placeholder="Jane Doe"
                className="h-11 w-full rounded-xl border border-[#2C2F33]/20 bg-[#FFF7EF] px-4 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/55 focus:border-[#D85C2F]"
                required
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="register-email" className="text-sm font-medium text-[#121417]">
                Email
              </label>
              <input
                id="register-email"
                type="email"
                value={formData.email}
                onChange={(event) => setFormData((current) => ({ ...current, email: event.target.value }))}
                autoComplete="email"
                placeholder="you@example.com"
                className="h-11 w-full rounded-xl border border-[#2C2F33]/20 bg-[#FFF7EF] px-4 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/55 focus:border-[#D85C2F]"
                required
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="register-phone" className="text-sm font-medium text-[#121417]">
                Phone Number (optional)
              </label>
              <input
                id="register-phone"
                type="tel"
                value={formData.phone}
                onChange={(event) => setFormData((current) => ({ ...current, phone: event.target.value }))}
                autoComplete="tel"
                placeholder="+1 555-0123"
                className="h-11 w-full rounded-xl border border-[#2C2F33]/20 bg-[#FFF7EF] px-4 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/55 focus:border-[#D85C2F]"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="register-password" className="text-sm font-medium text-[#121417]">
                Password
              </label>
              <input
                id="register-password"
                type="password"
                value={formData.password}
                onChange={(event) =>
                  setFormData((current) => ({
                    ...current,
                    password: event.target.value,
                  }))
                }
                autoComplete="new-password"
                placeholder="At least 6 characters"
                className="h-11 w-full rounded-xl border border-[#2C2F33]/20 bg-[#FFF7EF] px-4 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/55 focus:border-[#D85C2F]"
                required
                minLength={6}
              />
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium text-[#121417]">I want to...</p>
              <div className="grid gap-3">
                <label
                  htmlFor="register-role-rentee"
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
                    formData.role === "rentee"
                      ? "border-[#D85C2F]/45 bg-[#FFF7EF]"
                      : "border-[#2C2F33]/12 bg-white"
                  }`}
                >
                  <input
                    id="register-role-rentee"
                    type="radio"
                    name="register-role"
                    value="rentee"
                    checked={formData.role === "rentee"}
                    onChange={() => setFormData((current) => ({ ...current, role: "rentee" }))}
                    className="mt-1 size-4 accent-[#D85C2F]"
                  />
                  <div>
                    <p className="text-sm font-medium text-[#121417]">Rent cars</p>
                    <p className="text-xs text-[#2C2F33]/70">
                      Browse local vehicles and request trip bookings.
                    </p>
                  </div>
                </label>

                <label
                  htmlFor="register-role-renter"
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
                    formData.role === "renter"
                      ? "border-[#D85C2F]/45 bg-[#FFF7EF]"
                      : "border-[#2C2F33]/12 bg-white"
                  }`}
                >
                  <input
                    id="register-role-renter"
                    type="radio"
                    name="register-role"
                    value="renter"
                    checked={formData.role === "renter"}
                    onChange={() => setFormData((current) => ({ ...current, role: "renter" }))}
                    className="mt-1 size-4 accent-[#D85C2F]"
                  />
                  <div>
                    <p className="text-sm font-medium text-[#121417]">List my car</p>
                    <p className="text-xs text-[#2C2F33]/70">
                      Publish your vehicle and review incoming requests.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-full bg-[#121417] text-sm font-semibold text-[#F4EFE8] transition-colors hover:bg-[#D85C2F] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <div className="mt-6 text-center text-sm">
            <p className="text-[#2C2F33]/76">
              Already have an account?{" "}
              <Link
                to={`/login?mode=${loginModeFromRole(formData.role)}`}
                className="font-medium text-[#D85C2F] hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
