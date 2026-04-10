import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  BadgeX,
  Car,
  EyeOff,
  Gavel,
  LifeBuoy,
  LogOut,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { gsap } from "gsap";
import { toast } from "sonner";
import { useAuth } from "../context/authShared";
import {
  type AdminBookingRecord,
  type AdminListingRecord,
  type AdminOverview,
  type AdminUserRecord,
  AdminServiceError,
  fetchAdminBookings,
  fetchAdminListings,
  fetchAdminOverview,
  fetchAdminUsers,
  updateAdminListingModeration,
  updateAdminUserAccount,
  updateAdminUserVerification,
} from "../services/adminService";
import type { AccountStatus, AdminListingStatus, BookingStatus } from "../types";

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>",
)}")`;

const ACTION_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-full border px-4 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_24px_rgba(18,20,23,0.12)]";

const PANEL_CLASS =
  "rounded-[2.2rem] border border-[#2C2F33]/12 bg-white/82 shadow-[0_20px_48px_rgba(18,20,23,0.1)] backdrop-blur-xl";

function formatDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Unknown";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Unknown";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}

function moderationTone(status: AdminListingStatus): string {
  if (status === "approved") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "review") return "border-amber-200 bg-amber-50 text-amber-700";
  return "border-rose-200 bg-rose-50 text-rose-700";
}

function accountTone(status: AccountStatus): string {
  return status === "suspended"
    ? "border-rose-200 bg-rose-50 text-rose-700"
    : "border-emerald-200 bg-emerald-50 text-emerald-700";
}

function bookingTone(status: BookingStatus): string {
  if (status === "pending") return "border-amber-200 bg-amber-50 text-amber-700";
  if (status === "approved") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "completed") return "border-sky-200 bg-sky-50 text-sky-700";
  if (status === "rejected") return "border-rose-200 bg-rose-50 text-rose-700";
  return "border-slate-200 bg-slate-50 text-slate-700";
}

function alertTone(severity: AdminOverview["alerts"][number]["severity"]): string {
  if (severity === "critical") return "border-rose-200 bg-rose-50 text-rose-800";
  if (severity === "warning") return "border-amber-200 bg-amber-50 text-amber-800";
  return "border-slate-200 bg-slate-50 text-slate-800";
}

function roleCopy(role: AdminUserRecord["role"]): string {
  if (role === "renter") return "Owner";
  if (role === "admin") return "Admin";
  return "Rentee";
}

function rolePill(role: AdminUserRecord["role"]): string {
  if (role === "renter") return "border-[#D85C2F]/20 bg-[#D85C2F]/10 text-[#D85C2F]";
  if (role === "admin") return "border-indigo-200 bg-indigo-50 text-indigo-700";
  return "border-sky-200 bg-sky-50 text-sky-700";
}

function initials(name: string): string {
  const parts = name.split(" ").filter(Boolean).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "RD";
}

export function AdminDashboard() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const { user, logout, isAuthReady } = useAuth();

  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | "renter" | "rentee" | "admin">("all");
  const [userStatusFilter, setUserStatusFilter] = useState<"all" | AccountStatus>("all");
  const [userVerificationFilter, setUserVerificationFilter] = useState<"all" | "trusted" | "needs_review">("all");

  const [listingSearch, setListingSearch] = useState("");
  const [listingStatusFilter, setListingStatusFilter] = useState<"all" | AdminListingStatus>("all");
  const [listingFeaturedFilter, setListingFeaturedFilter] = useState<"all" | boolean>("all");

  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingStatusFilter, setBookingStatusFilter] = useState<"all" | BookingStatus>("all");

  const [userReasonDrafts, setUserReasonDrafts] = useState<Record<string, string>>({});
  const [listingReasonDrafts, setListingReasonDrafts] = useState<Record<string, string>>({});
  const [actionKey, setActionKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthReady) return;
    if (!user) {
      navigate("/login", { replace: true });
      return;
    }
    if (user.role !== "admin") {
      navigate(user.role === "renter" ? "/renter/dashboard" : "/rentee/dashboard", { replace: true });
    }
  }, [isAuthReady, navigate, user]);

  const overviewQuery = useQuery({
    queryKey: ["admin_overview"],
    queryFn: fetchAdminOverview,
    enabled: user?.role === "admin",
  });

  const usersQuery = useQuery({
    queryKey: ["admin_users", userSearch, userRoleFilter, userStatusFilter, userVerificationFilter],
    queryFn: () =>
      fetchAdminUsers({
        search: userSearch || undefined,
        role: userRoleFilter,
        accountStatus: userStatusFilter,
        verification: userVerificationFilter,
        limit: 24,
      }),
    enabled: user?.role === "admin",
  });

  const listingsQuery = useQuery({
    queryKey: ["admin_listings", listingSearch, listingStatusFilter, listingFeaturedFilter],
    queryFn: () =>
      fetchAdminListings({
        search: listingSearch || undefined,
        status: listingStatusFilter,
        featured: listingFeaturedFilter,
        limit: 24,
      }),
    enabled: user?.role === "admin",
  });

  const bookingsQuery = useQuery({
    queryKey: ["admin_bookings", bookingSearch, bookingStatusFilter],
    queryFn: () =>
      fetchAdminBookings({
        search: bookingSearch || undefined,
        status: bookingStatusFilter,
        limit: 18,
      }),
    enabled: user?.role === "admin",
  });

  const isLoading =
    overviewQuery.isLoading || usersQuery.isLoading || listingsQuery.isLoading || bookingsQuery.isLoading;

  useEffect(() => {
    if (isLoading) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".admin-reveal",
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.56, stagger: 0.06, ease: "power3.out" },
      );
    }, pageRef);

    return () => ctx.revert();
  }, [isLoading, userSearch, listingSearch, bookingSearch, userRoleFilter, listingStatusFilter, bookingStatusFilter]);

  const overview = overviewQuery.data;
  const metrics = overview?.metrics;
  const alerts = overview?.alerts ?? [];
  const recentActivity = overview?.recentActivity ?? [];
  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);
  const listings = useMemo(() => listingsQuery.data ?? [], [listingsQuery.data]);
  const bookings = useMemo(() => bookingsQuery.data ?? [], [bookingsQuery.data]);

  const reviewListings = useMemo(
    () => listings.filter((listing) => listing.moderation.adminStatus === "review").length,
    [listings],
  );
  
  const suspendedUsers = useMemo(
    () => users.filter((entry) => entry.accountStatus === "suspended").length,
    [users],
  );
  
  const bookingsAtRisk = useMemo(
    () =>
      bookings.filter(
        (booking) =>
          booking.car.adminStatus !== "approved" || booking.owner.accountStatus === "suspended",
      ).length,
    [bookings],
  );

  const platformHealth = useMemo(() => {
    if (!metrics) return "Loading platform health";
    if (metrics.reviewListings > 0 || metrics.suspendedUsers > 0) return "Needs attention";
    return "Stable";
  }, [metrics]);

  const hasQueryError =
    overviewQuery.isError || usersQuery.isError || listingsQuery.isError || bookingsQuery.isError;

  const refetchEverything = async () => {
    await Promise.all([
      overviewQuery.refetch(),
      usersQuery.refetch(),
      listingsQuery.refetch(),
      bookingsQuery.refetch(),
    ]);
  };

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const handleAdminError = (error: unknown, fallbackMessage: string) => {
    if (error instanceof AdminServiceError) {
      toast.error(error.message);
      return;
    }

    toast.error(fallbackMessage);
  };

  const handleAccountStatusChange = async (record: AdminUserRecord, nextStatus: AccountStatus) => {
    const reason = (userReasonDrafts[record.id] ?? record.accountStatusReason).trim();
    const nextActionKey = `user-status-${record.id}-${nextStatus}`;
    setActionKey(nextActionKey);

    try {
      await updateAdminUserAccount(record.id, {
        accountStatus: nextStatus,
        reason,
      });
      toast.success(nextStatus === "suspended" ? "Account suspended" : "Account reactivated");
      await refetchEverything();
    } catch (error) {
      handleAdminError(error, "Could not update the account status right now.");
    } finally {
      setActionKey((current) => (current === nextActionKey ? null : current));
    }
  };

  const handleVerificationToggle = async (
    record: AdminUserRecord,
    field: keyof AdminUserRecord["verification"],
  ) => {
    const nextActionKey = `user-verify-${record.id}-${field}`;
    setActionKey(nextActionKey);

    try {
      await updateAdminUserVerification(record.id, {
        [field]: !record.verification[field],
      });
      toast.success("Verification status updated");
      await refetchEverything();
    } catch (error) {
      handleAdminError(error, "Could not update verification right now.");
    } finally {
      setActionKey((current) => (current === nextActionKey ? null : current));
    }
  };

  const handleModerationChange = async (
    record: AdminListingRecord,
    updates: { adminStatus?: AdminListingStatus; featuredByAdmin?: boolean },
  ) => {
    const nextActionKey = `listing-${record.car.id}-${updates.adminStatus ?? "feature"}`;
    setActionKey(nextActionKey);

    try {
      await updateAdminListingModeration(record.car.id, {
        ...updates,
        reason: (listingReasonDrafts[record.car.id] ?? record.moderation.adminStatusReason).trim(),
      });
      toast.success("Listing moderation updated");
      await refetchEverything();
    } catch (error) {
      handleAdminError(error, "Could not update listing moderation right now.");
    } finally {
      setActionKey((current) => (current === nextActionKey ? null : current));
    }
  };

  if (!user || user.role !== "admin") {
    return null;
  }

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div
        className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply"
        style={{ backgroundImage: NOISE_TEXTURE }}
      />

      <div className="relative z-20 pb-20">
        <nav className="pointer-events-none fixed left-1/2 top-5 z-50 w-[94%] max-w-[1280px] -translate-x-1/2">
          <div className="pointer-events-auto rounded-[2.6rem] border border-[#2C2F33]/12 bg-[#F4EFE8]/86 px-4 py-3 text-[#121417] shadow-[0_24px_56px_rgba(18,20,23,0.18)] backdrop-blur-xl sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold tracking-[0.14em]">
                <Car className="size-5" />
                ROADEO
                <span className="rounded-full border border-current/20 px-2 py-0.5 text-[10px] uppercase tracking-[0.16em]">
                  Admin Ops
                </span>
              </div>

              <div className="hidden items-center gap-5 lg:flex">
                <AdminNavLink href="#overview">Overview</AdminNavLink>
                <AdminNavLink href="#users">Users</AdminNavLink>
                <AdminNavLink href="#listings">Listings</AdminNavLink>
                <AdminNavLink href="#bookings">Bookings</AdminNavLink>
                <AdminNavLink href="#support">Support</AdminNavLink>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/rentee/dashboard"
                  className={`${ACTION_CLASS} border-[#D85C2F]/28 bg-[#D85C2F]/12 text-[#D85C2F] hover:border-[#121417] hover:bg-[#121417] hover:text-white`}
                >
                  View Marketplace
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className={`${ACTION_CLASS} border-[#2C2F33]/14 bg-white text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white`}
                >
                  <LogOut className="mr-2 size-4" />
                  Logout
                </button>
              </div>
            </div>

            <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden">
              <AdminPill href="#overview">Overview</AdminPill>
              <AdminPill href="#users">Users</AdminPill>
              <AdminPill href="#listings">Listings</AdminPill>
              <AdminPill href="#bookings">Bookings</AdminPill>
              <AdminPill href="#support">Support</AdminPill>
            </div>
          </div>
        </nav>

        <main className="mx-auto w-[min(100%,1280px)] px-4 pt-36 sm:px-6 sm:pt-40">
          <section
            id="overview"
            className="admin-reveal overflow-hidden rounded-[2.7rem] border border-[#2C2F33]/12 bg-[#121417] px-6 py-8 text-[#F4EFE8] shadow-[0_28px_72px_rgba(18,20,23,0.26)] sm:px-8 sm:py-10"
          >
            <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-[#F4EFE8]/60">Platform control room</p>
                <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-[3.2rem]">
                  Keep users trusted, listings safe, and trips moving.
                </h1>
                <p className="mt-4 max-w-2xl text-sm text-[#F4EFE8]/74 sm:text-base">
                  This admin workspace is the third full role in Roadeo. It handles moderation, trust
                  signals, account safety, featured inventory, and booking oversight across the whole platform.
                </p>

                <div className="mt-6 flex flex-wrap gap-2">
                  <a
                    href="#listings"
                    className={`${ACTION_CLASS} border-white/18 bg-white/10 text-[#F4EFE8] hover:border-white hover:bg-white hover:text-[#121417]`}
                  >
                    Review listings
                  </a>
                  <a
                    href="#users"
                    className={`${ACTION_CLASS} border-white/18 bg-transparent text-[#F4EFE8] hover:border-white hover:bg-white hover:text-[#121417]`}
                  >
                    Audit accounts
                  </a>
                </div>
              </div>

              <StatusHero
                status={platformHealth}
                reviewListings={metrics?.reviewListings ?? reviewListings}
                suspendedUsers={metrics?.suspendedUsers ?? suspendedUsers}
                bookingsAtRisk={bookingsAtRisk}
                featuredListings={metrics?.featuredListings ?? 0}
              />
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                icon={Users}
                label="Total users"
                value={metrics?.totalUsers ?? users.length}
                copy={`${metrics?.activeRenters ?? 0} owners and ${metrics?.activeRentees ?? 0} renters active`}
              />
              <MetricCard
                icon={ShieldCheck}
                label="Listings live"
                value={metrics?.approvedListings ?? 0}
                copy={`${metrics?.reviewListings ?? 0} waiting review`}
              />
              <MetricCard
                icon={Sparkles}
                label="Featured inventory"
                value={metrics?.featuredListings ?? 0}
                copy="Boosted in renter discovery"
              />
              <MetricCard
                icon={Gavel}
                label="Open booking ops"
                value={(metrics?.pendingBookings ?? 0) + (metrics?.approvedBookings ?? 0)}
                copy={`${metrics?.completedBookings ?? 0} completed trips`}
              />
            </div>
          </section>

          {hasQueryError && (
            <div className="admin-reveal mt-6">
              <div className="rounded-[2rem] border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 shadow-[0_18px_44px_rgba(18,20,23,0.08)]">
                Some admin data did not load cleanly. You can still review the last successful data on screen
                and use the refresh action to try again.
                <button
                  type="button"
                  onClick={() => void refetchEverything()}
                  className="ml-3 inline-flex rounded-full border border-rose-300 px-3 py-1 font-semibold transition-colors hover:bg-white"
                >
                  Refresh
                </button>
              </div>
            </div>
          )}

          <section className="mt-6 grid gap-6 xl:grid-cols-[0.96fr_1.04fr]">
            <div className={`${PANEL_CLASS} admin-reveal p-5 sm:p-6`}>
              <SectionHeading
                eyebrow="Alerts"
                title="What needs action now"
                copy="Use this as the demo-friendly queue for moderation and support decisions."
              />

              <div className="mt-5 space-y-3">
                {alerts.map((alert) => (
                  <AlertCard key={alert.id} alert={alert} />
                ))}
              </div>
            </div>

            <div className={`${PANEL_CLASS} admin-reveal p-5 sm:p-6`}>
              <SectionHeading
                eyebrow="Activity"
                title="Recent platform movement"
                copy="New accounts, listings, and trip activity appear here so admins can spot issues quickly."
              />

              <div className="mt-5 space-y-3">
                {recentActivity.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[1.6rem] border border-[#2C2F33]/10 bg-[#FFF7EF] px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#121417]">{item.title}</p>
                        <p className="mt-1 text-sm text-[#2C2F33]/72">{item.copy}</p>
                      </div>
                      <span className="text-xs font-medium uppercase tracking-[0.12em] text-[#2C2F33]/56">
                        {item.kind}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[#2C2F33]/56">{formatDateTime(item.createdAt)}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section id="users" className="admin-reveal mt-8">
            <div className={`${PANEL_CLASS} p-5 sm:p-6`}>
              <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                <SectionHeading
                  eyebrow="Trust & access"
                  title="User operations"
                  copy="Suspend unsafe accounts, reactivate cleared users, and tighten verification status from one queue."
                />

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <SearchField
                    value={userSearch}
                    onChange={setUserSearch}
                    placeholder="Search name, email, or city"
                    ariaLabel="Search users"
                  />
                  <SelectField
                    value={userRoleFilter}
                    onChange={(value) => setUserRoleFilter(value as typeof userRoleFilter)}
                    ariaLabel="Filter user role"
                    options={[
                      { value: "all", label: "All roles" },
                      { value: "renter", label: "Owners" },
                      { value: "rentee", label: "Rentees" },
                      { value: "admin", label: "Admins" },
                    ]}
                  />
                  <SelectField
                    value={userStatusFilter}
                    onChange={(value) => setUserStatusFilter(value as typeof userStatusFilter)}
                    ariaLabel="Filter user status"
                    options={[
                      { value: "all", label: "All account states" },
                      { value: "active", label: "Active" },
                      { value: "suspended", label: "Suspended" },
                    ]}
                  />
                  <SelectField
                    value={userVerificationFilter}
                    onChange={(value) => setUserVerificationFilter(value as typeof userVerificationFilter)}
                    ariaLabel="Filter user verification"
                    options={[
                      { value: "all", label: "All verification states" },
                      { value: "trusted", label: "Trusted / ID verified" },
                      { value: "needs_review", label: "Needs review" },
                    ]}
                  />
                </div>
              </div>

              <div className="mt-6 grid gap-4 xl:grid-cols-2">
                {users.map((record) => (
                  <UserOpsCard
                    key={record.id}
                    record={record}
                    currentAdminId={user.id}
                    actionKey={actionKey}
                    reasonValue={userReasonDrafts[record.id] ?? record.accountStatusReason}
                    onReasonChange={(value) =>
                      setUserReasonDrafts((current) => ({ ...current, [record.id]: value }))
                    }
                    onAccountStatusChange={handleAccountStatusChange}
                    onVerificationToggle={handleVerificationToggle}
                  />
                ))}
              </div>
            </div>
          </section>

          <section id="listings" className="admin-reveal mt-8">
            <div className={`${PANEL_CLASS} p-5 sm:p-6`}>
              <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                <SectionHeading
                  eyebrow="Moderation queue"
                  title="Listing review and featuring"
                  copy="Approve new listings, hide questionable ones, and manually feature the best inventory."
                />

                <div className="grid gap-3 sm:grid-cols-3 xl:min-w-[700px]">
                  <SearchField
                    value={listingSearch}
                    onChange={setListingSearch}
                    placeholder="Search listing, owner, or city"
                    ariaLabel="Search listings"
                  />
                  <SelectField
                    value={listingStatusFilter}
                    onChange={(value) => setListingStatusFilter(value as typeof listingStatusFilter)}
                    ariaLabel="Filter listing moderation status"
                    options={[
                      { value: "all", label: "All moderation states" },
                      { value: "review", label: "In review" },
                      { value: "approved", label: "Approved" },
                      { value: "hidden", label: "Hidden" },
                    ]}
                  />
                  <SelectField
                    value={String(listingFeaturedFilter)}
                    onChange={(value) =>
                      setListingFeaturedFilter(value === "all" ? "all" : value === "true")
                    }
                    ariaLabel="Filter featured listings"
                    options={[
                      { value: "all", label: "All spotlight states" },
                      { value: "true", label: "Featured only" },
                      { value: "false", label: "Not featured" },
                    ]}
                  />
                </div>
              </div>

              <div className="mt-6 grid gap-4 xl:grid-cols-2">
                {listings.map((record) => (
                  <ListingOpsCard
                    key={record.car.id}
                    record={record}
                    actionKey={actionKey}
                    reasonValue={listingReasonDrafts[record.car.id] ?? record.moderation.adminStatusReason}
                    onReasonChange={(value) =>
                      setListingReasonDrafts((current) => ({ ...current, [record.car.id]: value }))
                    }
                    onModerationChange={handleModerationChange}
                  />
                ))}
              </div>
            </div>
          </section>

          <section id="bookings" className="admin-reveal mt-8">
            <div className={`${PANEL_CLASS} p-5 sm:p-6`}>
              <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                <SectionHeading
                  eyebrow="Trip oversight"
                  title="Booking health"
                  copy="Admins can monitor when active trips are affected by hidden listings or suspended owners."
                />

                <div className="grid gap-3 sm:grid-cols-2 xl:min-w-[520px]">
                  <SearchField
                    value={bookingSearch}
                    onChange={setBookingSearch}
                    placeholder="Search trip, renter, or owner"
                    ariaLabel="Search bookings"
                  />
                  <SelectField
                    value={bookingStatusFilter}
                    onChange={(value) => setBookingStatusFilter(value as typeof bookingStatusFilter)}
                    ariaLabel="Filter booking status"
                    options={[
                      { value: "all", label: "All booking states" },
                      { value: "pending", label: "Pending" },
                      { value: "approved", label: "Approved" },
                      { value: "completed", label: "Completed" },
                      { value: "rejected", label: "Rejected" },
                      { value: "cancelled", label: "Cancelled" },
                    ]}
                  />
                </div>
              </div>

              <div className="mt-6 grid gap-4 xl:grid-cols-2">
                {bookings.map((record) => (
                  <BookingOpsCard key={record.id} record={record} />
                ))}
              </div>
            </div>
          </section>

          <section id="support" className="admin-reveal mt-8">
            <div className="grid gap-6 xl:grid-cols-3">
              <SupportCard
                eyebrow="Role coverage"
                title="What this third role adds"
                copy="Admins now have their own authenticated route, moderation controls, trust workflow, and booking oversight instead of just a hidden enum in the database."
                tone="dark"
                bullets={[
                  "Suspend or reactivate accounts with a saved reason.",
                  "Approve, review, hide, and feature listings from the same queue.",
                  "See when booking activity is affected by trust or moderation issues.",
                ]}
              />
              <SupportCard
                eyebrow="Demo script"
                title="Best submission walkthrough"
                copy="Show the three roles one by one with separate browser profiles or devices."
                bullets={[
                  "Owner creates or edits a listing, which moves into review.",
                  "Admin approves that listing and features another one.",
                  "Rentee refreshes search and sees the featured car while hidden ones stay out of results.",
                ]}
              />
              <SupportCard
                eyebrow="Mobile quality"
                title="Ops on smaller screens"
                copy="Everything in this admin surface is card-based, stacked, and touch-sized so you can demonstrate it cleanly on a phone viewport."
                bullets={[
                  "Filter controls collapse into vertical grids.",
                  "Action buttons keep a minimum touch height.",
                  "Long data sets stay readable without sideways scrolling.",
                ]}
              />
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

function AdminNavLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      className="text-sm font-medium text-[#2C2F33]/76 transition-colors hover:text-[#D85C2F]"
    >
      {children}
    </a>
  );
}

function AdminPill({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      className="inline-flex shrink-0 rounded-full border border-[#2C2F33]/14 bg-white px-3 py-1.5 text-xs font-semibold text-[#121417] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] hover:text-white"
    >
      {children}
    </a>
  );
}

function SectionHeading({
  eyebrow,
  title,
  copy,
}: {
  eyebrow: string;
  title: string;
  copy: string;
}) {
  return (
    <div>
      <p className="text-xs uppercase tracking-[0.15em] text-[#2C2F33]/60">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-semibold leading-tight text-[#121417]">{title}</h2>
      <p className="mt-2 max-w-2xl text-sm text-[#2C2F33]/72 sm:text-base">{copy}</p>
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  copy,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  copy: string;
}) {
  return (
    <div className="rounded-[1.8rem] border border-white/12 bg-white/8 p-4 backdrop-blur">
      <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/14 bg-white/10 text-[#F4EFE8]">
        <Icon className="size-4" />
      </div>
      <p className="mt-4 text-xs uppercase tracking-[0.12em] text-[#F4EFE8]/60">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-white">{value}</p>
      <p className="mt-2 text-sm text-[#F4EFE8]/70">{copy}</p>
    </div>
  );
}

function StatusHero({
  status,
  reviewListings,
  suspendedUsers,
  bookingsAtRisk,
  featuredListings,
}: {
  status: string;
  reviewListings: number;
  suspendedUsers: number;
  bookingsAtRisk: number;
  featuredListings: number;
}) {
  return (
    <div className="rounded-[2.1rem] border border-white/12 bg-white/8 p-5 backdrop-blur sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.14em] text-[#F4EFE8]/60">Platform health</p>
          <h3 className="mt-2 text-2xl font-semibold text-white">{status}</h3>
          <p className="mt-2 text-sm text-[#F4EFE8]/74">
            Review queues and trust actions flow through here before listings are visible to renters.
          </p>
        </div>
        <span className="rounded-full border border-white/12 bg-black/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#F4EFE8]">
          Admin live
        </span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <MiniStat label="Listings in review" value={reviewListings} />
        <MiniStat label="Suspended users" value={suspendedUsers} />
        <MiniStat label="Trips at risk" value={bookingsAtRisk} />
        <MiniStat label="Featured cars" value={featuredListings} />
      </div>
    </div>
  );
}

function AlertCard({ alert }: { alert: AdminOverview["alerts"][number] }) {
  return (
    <div className={`rounded-[1.7rem] border px-4 py-4 ${alertTone(alert.severity)}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{alert.title}</p>
          <p className="mt-1 text-sm opacity-85">{alert.copy}</p>
        </div>
        <span className="rounded-full border border-current/15 px-3 py-1 text-xs font-semibold">
          {alert.count}
        </span>
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[1.4rem] border border-white/12 bg-black/16 px-4 py-3">
      <p className="text-xs uppercase tracking-[0.12em] text-[#F4EFE8]/56">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
    </div>
  );
}

function SearchField({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
}) {
  return (
    <label className="relative block">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#2C2F33]/55" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="h-11 w-full rounded-full border border-[#2C2F33]/14 bg-[#FFF7EF] pl-10 pr-4 text-sm text-[#121417] outline-none transition-all duration-200 placeholder:text-[#2C2F33]/44 focus:border-[#D85C2F]/44 focus:bg-white"
      />
    </label>
  );
}

function SelectField({
  value,
  onChange,
  ariaLabel,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={ariaLabel}
      className="h-11 rounded-full border border-[#2C2F33]/14 bg-[#FFF7EF] px-4 text-sm font-medium text-[#121417] outline-none transition-all duration-200 hover:border-[#121417]/30 hover:bg-white focus:border-[#D85C2F]/44"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function UserOpsCard({
  record,
  currentAdminId,
  actionKey,
  reasonValue,
  onReasonChange,
  onAccountStatusChange,
  onVerificationToggle,
}: {
  record: AdminUserRecord;
  currentAdminId: string;
  actionKey: string | null;
  reasonValue: string;
  onReasonChange: (value: string) => void;
  onAccountStatusChange: (record: AdminUserRecord, nextStatus: AccountStatus) => void;
  onVerificationToggle: (
    record: AdminUserRecord,
    field: keyof AdminUserRecord["verification"],
  ) => void;
}) {
  const isSuspending = actionKey === `user-status-${record.id}-suspended`;
  const isActivating = actionKey === `user-status-${record.id}-active`;

  return (
    <article className="rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-5 shadow-[0_16px_38px_rgba(18,20,23,0.06)]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#121417] text-sm font-semibold text-[#F4EFE8]">
            {initials(record.name)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-semibold text-[#121417]">{record.name}</h3>
              <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${rolePill(record.role)}`}>
                {roleCopy(record.role)}
              </span>
              <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${accountTone(record.accountStatus)}`}>
                {record.accountStatus}
              </span>
            </div>
            <p className="mt-1 text-sm text-[#2C2F33]/72">{record.email}</p>
            <p className="mt-1 text-sm text-[#2C2F33]/66">
              {record.location} · Joined {formatDate(record.createdAt)}
            </p>
          </div>
        </div>

        <Link
          to={`/user/${record.id}`}
          className="inline-flex min-h-10 items-center rounded-full border border-[#2C2F33]/14 bg-white px-4 text-sm font-semibold text-[#121417] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] hover:text-white"
        >
          View public profile
        </Link>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MiniSurface label="Listings" value={record.stats.listingCount} />
        <MiniSurface label="Live listings" value={record.stats.liveListingCount} />
        <MiniSurface label="Pending requests" value={record.stats.pendingRequests} />
        <MiniSurface label="Completed trips" value={record.stats.completedTrips} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <VerificationButton
          active={record.verification.emailVerified}
          label="Email"
          busy={actionKey === `user-verify-${record.id}-emailVerified`}
          onClick={() => onVerificationToggle(record, "emailVerified")}
        />
        <VerificationButton
          active={record.verification.phoneVerified}
          label="Phone"
          busy={actionKey === `user-verify-${record.id}-phoneVerified`}
          onClick={() => onVerificationToggle(record, "phoneVerified")}
        />
        <VerificationButton
          active={record.verification.idVerified}
          label="ID"
          busy={actionKey === `user-verify-${record.id}-idVerified`}
          onClick={() => onVerificationToggle(record, "idVerified")}
        />
        <VerificationButton
          active={record.verification.studentVerified}
          label="Student"
          busy={actionKey === `user-verify-${record.id}-studentVerified`}
          onClick={() => onVerificationToggle(record, "studentVerified")}
        />
      </div>

      <label className="mt-4 block">
        <span className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-[#2C2F33]/56">
          Account note
        </span>
        <textarea
          value={reasonValue}
          onChange={(event) => onReasonChange(event.target.value)}
          rows={3}
          placeholder="Why is this account suspended or reactivated?"
          className="w-full resize-none rounded-[1.4rem] border border-[#2C2F33]/12 bg-white px-4 py-3 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/42 focus:border-[#D85C2F]/44"
        />
      </label>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onAccountStatusChange(record, "active")}
          disabled={record.accountStatus === "active" || isActivating}
          className={`${ACTION_CLASS} border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-700 hover:bg-emerald-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50`}
        >
          <BadgeCheck className="mr-2 size-4" />
          {isActivating ? "Reactivating..." : "Reactivate"}
        </button>
        <button
          type="button"
          onClick={() => onAccountStatusChange(record, "suspended")}
          disabled={record.accountStatus === "suspended" || currentAdminId === record.id || isSuspending}
          className={`${ACTION_CLASS} border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-700 hover:bg-rose-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50`}
        >
          <BadgeX className="mr-2 size-4" />
          {currentAdminId === record.id ? "Your account" : isSuspending ? "Suspending..." : "Suspend"}
        </button>
      </div>
    </article>
  );
}

function VerificationButton({
  active,
  busy,
  label,
  onClick,
}: {
  active: boolean;
  busy: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 ${
        active
          ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-700 hover:bg-emerald-700 hover:text-white"
          : "border-[#2C2F33]/12 bg-white text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white"
      } disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {active ? <BadgeCheck className="size-3.5" /> : <BadgeX className="size-3.5" />}
      {busy ? `${label}...` : label}
    </button>
  );
}

function MiniSurface({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[1.4rem] border border-[#2C2F33]/10 bg-white px-4 py-3">
      <p className="text-xs uppercase tracking-[0.12em] text-[#2C2F33]/56">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-[#121417]">{value}</p>
    </div>
  );
}

function ListingOpsCard({
  record,
  actionKey,
  reasonValue,
  onReasonChange,
  onModerationChange,
}: {
  record: AdminListingRecord;
  actionKey: string | null;
  reasonValue: string;
  onReasonChange: (value: string) => void;
  onModerationChange: (
    record: AdminListingRecord,
    updates: { adminStatus?: AdminListingStatus; featuredByAdmin?: boolean },
  ) => void;
}) {
  const imageUrl = record.car.imageUrls?.[0] || record.car.imageUrl;

  return (
    <article className="overflow-hidden rounded-[2rem] border border-[#2C2F33]/12 bg-white shadow-[0_18px_42px_rgba(18,20,23,0.08)]">
      <div className="relative h-52 overflow-hidden">
        <img
          src={imageUrl}
          alt={`${record.car.make} ${record.car.model}`}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#121417]/66 via-[#121417]/18 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${moderationTone(record.moderation.adminStatus)}`}>
              {record.moderation.adminStatus}
            </span>
            {record.moderation.featuredByAdmin && (
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                Featured
              </span>
            )}
            <span className="rounded-full bg-[#121417]/84 px-3 py-1 text-xs font-semibold text-[#F4EFE8]">
              ${record.car.pricePerDay}/day
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-4 px-5 py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-semibold text-[#121417]">
              {record.car.make} {record.car.model} {record.car.year}
            </h3>
            <p className="mt-1 text-sm text-[#2C2F33]/72">
              {record.car.location} · {record.car.cargoVolumeL}L cargo
            </p>
            <p className="mt-1 text-sm text-[#2C2F33]/66">
              Owner: {record.owner.name} · Joined {formatDate(record.owner.memberSince)}
            </p>
          </div>

          <Link
            to={`/user/${record.owner.id}`}
            className="inline-flex min-h-10 items-center rounded-full border border-[#2C2F33]/14 bg-[#FFF7EF] px-4 text-sm font-semibold text-[#121417] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] hover:text-white"
          >
            Owner profile
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MiniSurface label="Pending requests" value={record.stats.pendingRequests} />
          <MiniSurface label="Upcoming trips" value={record.stats.upcomingApprovedTrips} />
          <MiniSurface label="Seats" value={record.car.seats} />
          <MiniSurface label="Owner rating" value={Math.round((record.owner.ratingAvg ?? 0) * 10) / 10} />
        </div>

        <label className="block">
          <span className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-[#2C2F33]/56">
            Moderation note
          </span>
          <textarea
            value={reasonValue}
            onChange={(event) => onReasonChange(event.target.value)}
            rows={3}
            placeholder="Why is this listing in review or hidden?"
            className="w-full resize-none rounded-[1.4rem] border border-[#2C2F33]/12 bg-[#FFF7EF] px-4 py-3 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/42 focus:border-[#D85C2F]/44"
          />
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onModerationChange(record, { adminStatus: "approved" })}
            disabled={actionKey === `listing-${record.car.id}-approved`}
            className={`${ACTION_CLASS} border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-700 hover:bg-emerald-700 hover:text-white disabled:opacity-50`}
          >
            <BadgeCheck className="mr-2 size-4" />
            {actionKey === `listing-${record.car.id}-approved` ? "Approving..." : "Approve"}
          </button>
          <button
            type="button"
            onClick={() => onModerationChange(record, { adminStatus: "review" })}
            disabled={actionKey === `listing-${record.car.id}-review`}
            className={`${ACTION_CLASS} border-amber-200 bg-amber-50 text-amber-700 hover:border-amber-700 hover:bg-amber-700 hover:text-white disabled:opacity-50`}
          >
            <Gavel className="mr-2 size-4" />
            {actionKey === `listing-${record.car.id}-review` ? "Queueing..." : "Send to review"}
          </button>
          <button
            type="button"
            onClick={() => onModerationChange(record, { adminStatus: "hidden" })}
            disabled={actionKey === `listing-${record.car.id}-hidden`}
            className={`${ACTION_CLASS} border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-700 hover:bg-rose-700 hover:text-white disabled:opacity-50`}
          >
            <EyeOff className="mr-2 size-4" />
            {actionKey === `listing-${record.car.id}-hidden` ? "Hiding..." : "Hide"}
          </button>
          <button
            type="button"
            onClick={() => onModerationChange(record, { featuredByAdmin: !record.moderation.featuredByAdmin })}
            disabled={actionKey === `listing-${record.car.id}-feature`}
            className={`${ACTION_CLASS} border-indigo-200 bg-indigo-50 text-indigo-700 hover:border-indigo-700 hover:bg-indigo-700 hover:text-white disabled:opacity-50`}
          >
            <Sparkles className="mr-2 size-4" />
            {record.moderation.featuredByAdmin ? "Remove feature" : "Feature listing"}
          </button>
        </div>
      </div>
    </article>
  );
}

function BookingOpsCard({ record }: { record: AdminBookingRecord }) {
  const flagged =
    record.car.adminStatus !== "approved" || record.owner.accountStatus === "suspended";

  return (
    <article className="rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-5 shadow-[0_16px_38px_rgba(18,20,23,0.06)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xl font-semibold text-[#121417]">{record.car.title}</h3>
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${bookingTone(record.status)}`}>
              {record.status}
            </span>
            {record.car.featuredByAdmin && (
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                Featured
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-[#2C2F33]/72">
            {record.rentee.name} · {record.rentee.email}
          </p>
          <p className="mt-1 text-sm text-[#2C2F33]/66">
            {formatDate(record.startDate)} to {formatDate(record.endDate)} · ${record.totalPrice.toFixed(2)}
          </p>
        </div>

        <Link
          to={`/user/${record.owner.id}`}
          className="inline-flex min-h-10 items-center rounded-full border border-[#2C2F33]/14 bg-white px-4 text-sm font-semibold text-[#121417] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] hover:text-white"
        >
          Owner profile
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${moderationTone(record.car.adminStatus)}`}>
          Listing: {record.car.adminStatus}
        </span>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${accountTone(record.owner.accountStatus)}`}>
          Owner: {record.owner.accountStatus}
        </span>
        <span className="rounded-full border border-[#2C2F33]/12 bg-white px-3 py-1 text-xs font-semibold text-[#121417]">
          Location: {record.car.location}
        </span>
      </div>

      {flagged && (
        <div className="mt-4 rounded-[1.5rem] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          This booking touches a listing or owner account that needs admin attention. Use the user or
          listing queue above before this becomes a renter support issue.
        </div>
      )}

      {record.message && (
        <div className="mt-4 rounded-[1.5rem] border border-[#2C2F33]/10 bg-white px-4 py-3 text-sm text-[#2C2F33]/78">
          "{record.message}"
        </div>
      )}
    </article>
  );
}

function SupportCard({
  eyebrow,
  title,
  copy,
  bullets,
  tone = "light",
}: {
  eyebrow: string;
  title: string;
  copy: string;
  bullets: string[];
  tone?: "light" | "dark";
}) {
  const toneClass =
    tone === "dark"
      ? "border-[#121417]/12 bg-[#121417] text-[#F4EFE8] shadow-[0_24px_56px_rgba(18,20,23,0.22)]"
      : "border-[#2C2F33]/12 bg-white text-[#121417] shadow-[0_18px_44px_rgba(18,20,23,0.08)]";
  const copyClass = tone === "dark" ? "text-[#F4EFE8]/72" : "text-[#2C2F33]/72";
  const bulletClass = tone === "dark" ? "bg-white/12" : "bg-[#D85C2F]/12";

  return (
    <article className={`rounded-[2.2rem] border p-6 ${toneClass}`}>
      <p className={`text-xs uppercase tracking-[0.14em] ${copyClass}`}>{eyebrow}</p>
      <h3 className="mt-3 text-2xl font-semibold">{title}</h3>
      <p className={`mt-3 text-sm ${copyClass}`}>{copy}</p>
      <div className="mt-5 space-y-3">
        {bullets.map((bullet) => (
          <div key={bullet} className="flex items-start gap-3">
            <span className={`mt-1 inline-flex h-2.5 w-2.5 shrink-0 rounded-full ${bulletClass}`} />
            <p className={`text-sm ${copyClass}`}>{bullet}</p>
          </div>
        ))}
      </div>
      <div className={`mt-5 inline-flex items-center gap-2 text-sm font-semibold ${copyClass}`}>
        <LifeBuoy className="size-4" />
        Admin-ready for demo
      </div>
    </article>
  );
}
