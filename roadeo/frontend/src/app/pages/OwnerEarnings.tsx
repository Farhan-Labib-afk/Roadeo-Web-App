/**
 * OwnerEarnings.tsx
 *
 * Analytics dashboard for car owners showing monthly earnings,
 * occupancy rate, and best performing months.
 * Route: /renter/earnings
 */

import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  Car,
  ChevronRight,
  LogOut,
  Star,
  TrendingUp,
  UserCircle2,
  Wallet,
} from 'lucide-react';
import { gsap } from 'gsap';
import { useAuth } from '../context/authShared';
import { fetchOwnerEarnings, type EarningsSummary, type MonthlyEarning } from '../services/earningsService';
import { toast } from 'sonner';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: 'CAD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

// ─── Bar Chart ────────────────────────────────────────────────────────────────

function EarningsBarChart({ data }: { data: MonthlyEarning[] }) {
  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-[#2C2F33]/50">
        No earnings data yet
      </div>
    );
  }

  const chartData = data.map((m) => ({
    month: m.month.split(' ')[0], // "Jan", "Feb", etc.
    earnings: m.earnings,
    bookings: m.bookingCount,
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#2C2F33" opacity={0.08} />
        <XAxis
          dataKey="month"
          tick={{ fontSize: 11, fill: '#2C2F33', opacity: 0.6 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: '#2C2F33', opacity: 0.6 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${v}`}
        />
        <Tooltip
          formatter={(value: number) => [`$${value}`, 'Earnings']}
          contentStyle={{
            borderRadius: '12px',
            border: '1px solid rgba(44,47,51,0.1)',
            boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
          }}
        />
        <Bar dataKey="earnings" fill="#D85C2F" radius={[6, 6, 0, 0]} maxBarSize={60} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#2C2F33]/10 bg-white p-5 shadow-sm">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#D85C2F]/10 text-[#D85C2F]">
        {icon}
      </div>
      <p className="text-xs uppercase tracking-widest text-[#2C2F33]/50">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-[#121417]">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[#2C2F33]/60">{sub}</p>}
    </div>
  );
}

// ─── Occupancy Row ────────────────────────────────────────────────────────────

function OccupancyRow({ carName, rate, daysRented }: { carName: string; rate: number; daysRented: number }) {
  return (
    <div className="flex items-center gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center justify-between">
          <span className="truncate text-sm font-medium text-[#121417]">{carName}</span>
          <span className="ml-2 shrink-0 text-sm font-semibold text-[#D85C2F]">{rate}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#2C2F33]/10">
          <div
            className="h-full rounded-full bg-[#D85C2F] transition-all duration-700"
            style={{ width: `${rate}%` }}
          />
        </div>
        <span className="text-xs text-[#2C2F33]/50">{daysRented} days rented</span>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function OwnerEarnings() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const heroRef = useRef<HTMLDivElement>(null);

  const [summary, setSummary] = useState<EarningsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Animate on mount
  useEffect(() => {
    if (!heroRef.current) return;
    gsap.fromTo(
      heroRef.current.querySelectorAll('.animate-in'),
      { opacity: 0, y: 24 },
      { opacity: 1, y: 0, duration: 0.5, stagger: 0.08, ease: 'power2.out' },
    );
  }, [loading]);

  // Fetch data
  useEffect(() => {
    let cancelled = false;
    setTimeout(() => { if (!cancelled) setLoading(true); }, 0);

    fetchOwnerEarnings()
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch(() => {
        if (!cancelled) toast.error('Failed to load earnings data');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#F4EFE8] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]">

      {/* Nav */}
      <nav className="sticky top-0 z-40 border-b border-[#2C2F33]/10 bg-[#F4EFE8]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-4">
            <Link to="/renter/dashboard" className="flex items-center gap-1.5 text-sm text-[#2C2F33]/70 hover:text-[#121417] transition-colors">
              <ArrowLeft size={16} />
              Dashboard
            </Link>
            <span className="text-[#2C2F33]/30">/</span>
            <span className="text-sm font-semibold text-[#121417]">Earnings</span>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/renter/profile" className="flex items-center gap-2 rounded-full border border-[#2C2F33]/15 bg-white px-3 py-1.5 text-sm text-[#121417] hover:border-[#D85C2F]/40 transition-colors">
              <UserCircle2 size={16} />
              {user?.name?.split(' ')[0]}
            </Link>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-full border border-[#2C2F33]/15 bg-white px-3 py-1.5 text-sm text-[#2C2F33]/70 hover:text-red-600 transition-colors"
            >
              <LogOut size={14} />
              Sign out
            </button>
          </div>
        </div>
      </nav>

      {/* Content */}
      <main ref={heroRef} className="mx-auto max-w-6xl px-6 py-10">

        {/* Header */}
        <div className="animate-in mb-8">
          <h1 className="text-3xl font-semibold text-[#121417]">Earnings Dashboard</h1>
          <p className="mt-1 text-sm text-[#2C2F33]/60">Track your rental income and car performance</p>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl bg-[#2C2F33]/10" />
            ))}
          </div>
        ) : summary ? (
          <>
            {/* Stat Cards */}
            <div className="animate-in mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <StatCard
                icon={<Wallet size={20} />}
                label="Total Earnings"
                value={formatCurrency(summary.totalEarnings)}
                sub={`${summary.totalBookings} completed booking${summary.totalBookings !== 1 ? 's' : ''}`}
              />
              <StatCard
                icon={<TrendingUp size={20} />}
                label="Avg per Booking"
                value={formatCurrency(summary.averagePerBooking)}
              />
              <StatCard
                icon={<Calendar size={20} />}
                label="Days Rented"
                value={`${summary.totalDaysRented}`}
                sub="across all cars"
              />
              <StatCard
                icon={<Star size={20} />}
                label="Best Month"
                value={summary.bestMonth ? formatCurrency(summary.bestMonth.earnings) : '—'}
                sub={summary.bestMonth?.month ?? 'No data yet'}
              />
            </div>

            {/* Monthly Chart */}
            <div className="animate-in mb-6 rounded-2xl border border-[#2C2F33]/10 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <BarChart3 size={18} className="text-[#D85C2F]" />
                <h2 className="font-semibold text-[#121417]">Monthly Earnings</h2>
              </div>
              <EarningsBarChart data={summary.monthlyBreakdown} />
            </div>

            {/* Best Months Table */}
            {summary.monthlyBreakdown.length > 0 && (
              <div className="animate-in mb-6 rounded-2xl border border-[#2C2F33]/10 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <TrendingUp size={18} className="text-[#D85C2F]" />
                  <h2 className="font-semibold text-[#121417]">Best Performing Months</h2>
                </div>
                <div className="divide-y divide-[#2C2F33]/8">
                  {[...summary.monthlyBreakdown]
                    .sort((a, b) => b.earnings - a.earnings)
                    .slice(0, 5)
                    .map((month, i) => (
                      <div key={`${month.year}-${month.monthIndex}`} className="flex items-center justify-between py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#D85C2F]/10 text-xs font-bold text-[#D85C2F]">
                            {i + 1}
                          </span>
                          <span className="text-sm font-medium text-[#121417]">{month.month}</span>
                        </div>
                        <div className="flex items-center gap-6 text-sm">
                          <span className="text-[#2C2F33]/60">{month.bookingCount} booking{month.bookingCount !== 1 ? 's' : ''}</span>
                          <span className="text-[#2C2F33]/60">{month.daysRented} days</span>
                          <span className="font-semibold text-[#121417]">{formatCurrency(month.earnings)}</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Occupancy by Car */}
            {summary.occupancyByCar.length > 0 && (
              <div className="animate-in rounded-2xl border border-[#2C2F33]/10 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <Car size={18} className="text-[#D85C2F]" />
                  <h2 className="font-semibold text-[#121417]">Occupancy Rate by Car</h2>
                </div>
                <div className="flex flex-col gap-5">
                  {summary.occupancyByCar.map((car) => (
                    <OccupancyRow
                      key={car.carId}
                      carName={car.carName}
                      rate={car.occupancyRate}
                      daysRented={car.totalDaysRented}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Empty state */}
            {summary.totalBookings === 0 && (
              <div className="animate-in rounded-2xl border border-dashed border-[#2C2F33]/20 bg-white p-12 text-center">
                <Wallet size={40} className="mx-auto mb-3 text-[#2C2F33]/30" />
                <p className="font-medium text-[#121417]">No earnings yet</p>
                <p className="mt-1 text-sm text-[#2C2F33]/60">Your earnings will appear here once bookings are approved.</p>
                <Link
                  to="/renter/listings"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#121417] px-5 py-2 text-sm font-semibold text-white hover:bg-[#D85C2F] transition-colors"
                >
                  Manage Listings <ChevronRight size={14} />
                </Link>
              </div>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}