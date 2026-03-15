import { Link, useNavigate, useSearchParams } from 'react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Bell,
  CalendarRange,
  Car,
  ChevronDown,
  Clock3,
  Inbox,
  LogOut,
  MapPin,
  MessageCircle,
  RefreshCw,
  UserCircle2,
} from 'lucide-react';
import { gsap } from 'gsap';
import { useQuery } from '@tanstack/react-query';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import { useAuth } from '../context/AuthContext';
import { getBookings, getCars, getConversations, getOrCreateConversationId } from '../utils/mockData';
import { getFallbackImage } from '../services/carInventoryService';
import type { Booking, BookingStatus, Car as CarType } from '../types';

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

type TripsTab = 'all' | 'pending' | 'upcoming' | 'past';

type TripRecord = {
  booking: Booking;
  car?: CarType;
  imageUrl: string;
  title: string;
  location: string;
};

function isTripsTab(value: string | null): value is TripsTab {
  return value === 'all' || value === 'pending' || value === 'upcoming' || value === 'past';
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function toStartOfDay(value: Date): Date {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
}

function parseDate(value: string): Date | undefined {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed;
}

function toInputDate(value: string): string | undefined {
  const parsed = parseDate(value);
  if (!parsed) return undefined;
  return parsed.toISOString().slice(0, 10);
}

function formatDate(value: string): string {
  const parsed = parseDate(value);
  if (!parsed) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(parsed);
}

function formatDateRange(startDate: string, endDate: string): string {
  return `${formatDate(startDate)} - ${formatDate(endDate)}`;
}

function startsInCopy(startDate: string): string {
  const parsed = parseDate(startDate);
  if (!parsed) return 'Starts soon';

  const today = toStartOfDay(new Date());
  const start = toStartOfDay(parsed);
  const diff = Math.round((start.getTime() - today.getTime()) / ONE_DAY_MS);

  if (diff <= -1) return 'Already in progress';
  if (diff === 0) return 'Starts today';
  if (diff === 1) return 'Starts tomorrow';
  return `Starts in ${diff} days`;
}

function statusLabel(status: BookingStatus): string {
  if (status === 'pending') return 'Pending Approval';
  if (status === 'approved') return 'Approved';
  if (status === 'completed') return 'Completed';
  if (status === 'cancelled') return 'Cancelled';
  if (status === 'rejected') return 'Declined';
  return 'Updated';
}

function statusBadgeClass(status: BookingStatus): string {
  if (status === 'pending') {
    return 'border-[#2C2F33]/16 bg-white text-[#2C2F33]';
  }
  if (status === 'approved') {
    return 'border-[#D85C2F]/30 bg-[#D85C2F]/12 text-[#D85C2F]';
  }
  if (status === 'completed') {
    return 'border-[#2C2F33]/16 bg-[#F4EFE8] text-[#2C2F33]/80';
  }
  return 'border-[#2C2F33]/16 bg-[#F4EFE8] text-[#2C2F33]/80';
}

function compareByStartAsc(a: TripRecord, b: TripRecord): number {
  return new Date(a.booking.startDate).getTime() - new Date(b.booking.startDate).getTime();
}

function compareByCreatedDesc(a: TripRecord, b: TripRecord): number {
  return new Date(b.booking.createdAt).getTime() - new Date(a.booking.createdAt).getTime();
}

function compareByEndDesc(a: TripRecord, b: TripRecord): number {
  return new Date(b.booking.endDate).getTime() - new Date(a.booking.endDate).getTime();
}

function buildTripHref(trip: TripRecord): string {
  const params = new URLSearchParams();
  const from = toInputDate(trip.booking.startDate);
  const to = toInputDate(trip.booking.endDate);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (trip.car?.city) params.set('city', trip.car.city);
  return params.toString() ? `/rentee/car/${trip.booking.carId}?${params.toString()}` : `/rentee/car/${trip.booking.carId}`;
}

async function fetchRenteeTrips(renteeId: string): Promise<TripRecord[]> {
  await wait(260);
  const carsById = new Map(getCars().map((car) => [car.id, car]));

  return getBookings()
    .filter((booking) => booking.renteeId === renteeId)
    .map((booking, index) => {
      const car = carsById.get(booking.carId);
      const gallery = car?.imageUrls?.length ? car.imageUrls : car?.imageUrl ? [car.imageUrl] : [];
      return {
        booking,
        car,
        imageUrl: gallery[0] || getFallbackImage(index),
        title: car ? `${car.year} ${car.make} ${car.model}` : 'Listing unavailable',
        location: car?.location || car?.city || 'Location unavailable',
      };
    });
}

export function RenteeTrips() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout } = useAuth();

  const [isScrolled, setIsScrolled] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [visiblePastCount, setVisiblePastCount] = useState(6);

  useEffect(() => {
    if (!user) navigate('/login?mode=rent');
  }, [navigate, user]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }

    const updateUnread = () => {
      const conversations = getConversations(user.id, 'rentee');
      const total = conversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0);
      setUnreadCount(total);
    };

    updateUnread();
    const intervalId = window.setInterval(updateUnread, 5000);
    return () => window.clearInterval(intervalId);
  }, [user]);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const activeTab: TripsTab = useMemo(() => {
    const value = searchParams.get('tab');
    return isTripsTab(value) ? value : 'all';
  }, [searchParams]);

  const setActiveTab = (tab: TripsTab) => {
    const params = new URLSearchParams(searchParams);
    params.set('tab', tab);
    setSearchParams(params);
  };

  const tripsQuery = useQuery({
    queryKey: ['rentee_trips_library', user?.id || 'guest'],
    queryFn: () => fetchRenteeTrips(user?.id || ''),
    enabled: !!user,
  });

  const allTrips = tripsQuery.data || [];
  const today = useMemo(() => toStartOfDay(new Date()), []);

  const pendingTrips = useMemo(
    () => allTrips.filter((trip) => trip.booking.status === 'pending').sort(compareByCreatedDesc),
    [allTrips]
  );

  const upcomingTrips = useMemo(() => {
    return allTrips
      .filter((trip) => trip.booking.status === 'approved')
      .filter((trip) => {
        const end = parseDate(trip.booking.endDate);
        return !!end && toStartOfDay(end).getTime() >= today.getTime();
      })
      .sort(compareByStartAsc);
  }, [allTrips, today]);

  const pastTrips = useMemo(() => {
    return allTrips
      .filter((trip) => {
        if (trip.booking.status === 'completed' || trip.booking.status === 'cancelled' || trip.booking.status === 'rejected') {
          return true;
        }
        if (trip.booking.status === 'approved') {
          const end = parseDate(trip.booking.endDate);
          return !!end && toStartOfDay(end).getTime() < today.getTime();
        }
        return false;
      })
      .sort(compareByEndDesc);
  }, [allTrips, today]);

  const nextRideTrip = upcomingTrips[0];
  const remainingUpcoming = upcomingTrips.slice(1);
  const visiblePastTrips = pastTrips.slice(0, visiblePastCount);
  const canLoadMorePast = visiblePastCount < pastTrips.length;

  useEffect(() => {
    setVisiblePastCount(6);
  }, [activeTab]);

  useEffect(() => {
    if (tripsQuery.isLoading) return;

    const ctx = gsap.context(() => {
      gsap.from('.trips-head-item', {
        y: 20,
        opacity: 0,
        duration: 0.7,
        stagger: 0.07,
        ease: 'power3.out',
      });

      gsap.from('.trip-tab-item', {
        y: 14,
        opacity: 0,
        duration: 0.5,
        stagger: 0.05,
        ease: 'power2.out',
      });

      gsap.from('.trip-card-reveal', {
        y: 24,
        opacity: 0,
        duration: 0.65,
        stagger: 0.06,
        ease: 'power3.out',
      });
    }, pageRef);

    return () => ctx.revert();
  }, [activeTab, tripsQuery.isLoading, pendingTrips.length, upcomingTrips.length, pastTrips.length]);

  const initials = useMemo(() => {
    if (!user?.name) return 'RT';
    const parts = user.name.split(' ').filter(Boolean).slice(0, 2);
    return parts.map((part) => part[0].toUpperCase()).join('');
  }, [user?.name]);

  const handleLogout = () => {
    logout();
    navigate('/login?mode=rent');
  };

  const handleMessageOwner = (trip: TripRecord) => {
    if (!user) return;
    const threadId = getOrCreateConversationId(trip.booking.ownerId, user.id, trip.booking.carId);
    navigate(`/rentee/messages/${threadId}?carId=${trip.booking.carId}`);
  };

  if (!user) return null;

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply" style={{ backgroundImage: NOISE_TEXTURE }} />

      <div className="relative z-20 pb-20">
        <nav
          className="pointer-events-none fixed left-1/2 top-6 z-50 w-[90%] max-w-6xl -translate-x-1/2 transition-all duration-700"
          style={{ transitionTimingFunction: 'cubic-bezier(0.87, 0, 0.13, 1)' }}
        >
          <div
            className={`pointer-events-auto relative flex items-center justify-between rounded-full px-4 py-3 transition-all duration-700 sm:px-6 ${
              isScrolled
                ? 'border border-[#2C2F33]/12 bg-[#F4EFE8]/80 text-[#121417] shadow-[0_20px_50px_rgba(18,20,23,0.2)] backdrop-blur-xl'
                : 'border border-[#2C2F33]/12 bg-white/80 text-[#121417] backdrop-blur-xl'
            }`}
            style={{ transitionTimingFunction: 'cubic-bezier(0.87, 0, 0.13, 1)' }}
          >
            <Link
              to="/rentee/dashboard"
              className="flex items-center gap-2 text-sm font-semibold tracking-[0.14em]"
            >
              <Car className="size-5" />
              ROADEO
            </Link>

            <div className="flex items-center gap-2">
              <Link
                to="/rentee/dashboard"
                className="inline-flex h-10 items-center justify-center rounded-full border border-current/25 bg-white/10 px-4 text-sm font-medium transition hover:scale-[1.03]"
              >
                Dashboard
              </Link>

              <Link
                to="/rentee/inbox"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-current/25 bg-white/10 px-4 text-sm font-medium transition hover:scale-[1.03]"
                aria-label="Messages"
              >
                <Inbox className="size-4" />
                <span>Messages</span>
              </Link>

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-current/25 bg-white/10 transition hover:scale-[1.03]"
                    aria-label="Notifications"
                  >
                    <Bell className="size-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[10px] font-semibold text-white">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-72 rounded-2xl border-[#2C2F33]/12 bg-[#FFF7EF]/95 p-2 text-[#121417] shadow-[0_18px_44px_rgba(18,20,23,0.18)] backdrop-blur-xl"
                >
                  <DropdownMenuLabel className="rounded-xl border border-[#2C2F33]/10 bg-white/70 px-3 py-2">
                    Notifications
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                  {unreadCount > 0 && (
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/rentee/inbox')}
                    >
                      {unreadCount} unread message{unreadCount > 1 ? 's' : ''}
                    </DropdownMenuItem>
                  )}
                  {pendingTrips.length > 0 && (
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/rentee/trips?tab=pending')}
                    >
                      {pendingTrips.length} pending request{pendingTrips.length > 1 ? 's' : ''}
                    </DropdownMenuItem>
                  )}
                  {upcomingTrips.length > 0 && (
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/rentee/trips?tab=upcoming')}
                    >
                      {upcomingTrips.length} approved upcoming trip{upcomingTrips.length > 1 ? 's' : ''}
                    </DropdownMenuItem>
                  )}
                  {unreadCount === 0 && pendingTrips.length === 0 && upcomingTrips.length === 0 && (
                    <DropdownMenuItem
                      className="cursor-default rounded-xl px-3 py-2 text-sm font-medium text-[#2C2F33]/64 focus:bg-transparent focus:text-[#2C2F33]/64"
                      onSelect={(event) => event.preventDefault()}
                    >
                      No new notifications
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-10 items-center gap-1 rounded-full border border-current/25 bg-white/10 px-2.5 transition hover:scale-[1.02]"
                    aria-label="Profile menu"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#121417] text-xs font-semibold text-[#F4EFE8]">
                      {initials}
                    </span>
                    <ChevronDown className="size-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-60 rounded-2xl border-[#2C2F33]/12 bg-[#FFF7EF]/95 p-2 text-[#121417] shadow-[0_18px_44px_rgba(18,20,23,0.18)] backdrop-blur-xl"
                >
                  <DropdownMenuLabel className="rounded-xl border border-[#2C2F33]/10 bg-white/70 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <UserCircle2 className="size-4" />
                      <div>
                        <p>{user?.name || 'Roadeo user'}</p>
                        <p className="text-xs text-muted-foreground">Rentee</p>
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                  <DropdownMenuItem
                    className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                    onSelect={() => navigate('/profile')}
                  >
                    Profile
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                    onSelect={() => navigate('/rentee/dashboard')}
                  >
                    Dashboard
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                    onSelect={() => navigate('/rentee/inbox')}
                  >
                    Messages
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                  <DropdownMenuItem
                    className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#D85C2F] focus:bg-[#D85C2F]/14 focus:text-[#D85C2F]"
                    onSelect={handleLogout}
                  >
                    <LogOut className="mr-2 size-4" />
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </nav>

        <section className="px-4 pb-14 pt-32 sm:px-6 sm:pt-36">
          <div className="mx-auto w-[min(100%,1200px)]">
            <div className="trips-head-item mb-6">
              {tripsQuery.isLoading ? (
                <div className="flex gap-2">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="h-11 w-28 animate-pulse rounded-full border border-[#2C2F33]/10 bg-white" />
                  ))}
                </div>
              ) : (
                <div className="inline-flex w-full max-w-xl items-center gap-1 rounded-full border border-[#2C2F33]/14 bg-white p-1.5 shadow-[0_14px_34px_rgba(18,20,23,0.08)]">
                  <TripsTabButton
                    active={activeTab === 'all'}
                    label="All"
                    count={allTrips.length}
                    onClick={() => setActiveTab('all')}
                  />
                  <TripsTabButton
                    active={activeTab === 'pending'}
                    label="Pending"
                    count={pendingTrips.length}
                    onClick={() => setActiveTab('pending')}
                  />
                  <TripsTabButton
                    active={activeTab === 'upcoming'}
                    label="Upcoming"
                    count={upcomingTrips.length}
                    onClick={() => setActiveTab('upcoming')}
                  />
                  <TripsTabButton
                    active={activeTab === 'past'}
                    label="Past"
                    count={pastTrips.length}
                    onClick={() => setActiveTab('past')}
                  />
                </div>
              )}
            </div>

            <div>
              {tripsQuery.isError ? (
                <ErrorState onRetry={() => tripsQuery.refetch()} />
              ) : tripsQuery.isLoading ? (
                <TripsLoadingState />
              ) : activeTab === 'all' ? (
                allTrips.length ? (
                  <div className="space-y-8">
                    <TripsSection
                      title="Pending Requests"
                      subtitle="Requests waiting for owner approval."
                    >
                      {pendingTrips.length ? (
                        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                          {pendingTrips.map((trip) => (
                            <TripCard
                              key={trip.booking.id}
                              trip={trip}
                              primaryLabel="View Request"
                              helper="Waiting for owner approval."
                              statusOverride="pending"
                              onMessageOwner={() => handleMessageOwner(trip)}
                            />
                          ))}
                        </div>
                      ) : (
                        <MiniEmptyState message="No pending requests right now." />
                      )}
                    </TripsSection>

                    <TripsSection
                      title="Upcoming Trips"
                      subtitle="Approved rides and your next handoff."
                    >
                      {upcomingTrips.length ? (
                        <div className="space-y-5">
                          {nextRideTrip ? (
                            <NextRideCard
                              trip={nextRideTrip}
                              countdown={startsInCopy(nextRideTrip.booking.startDate)}
                              onMessageOwner={() => handleMessageOwner(nextRideTrip)}
                            />
                          ) : null}

                          {remainingUpcoming.length > 0 ? (
                            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                              {remainingUpcoming.map((trip) => (
                                <TripCard
                                  key={trip.booking.id}
                                  trip={trip}
                                  primaryLabel="View Trip"
                                  statusOverride="approved"
                                  onMessageOwner={() => handleMessageOwner(trip)}
                                />
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <MiniEmptyState message="No approved trips yet." />
                      )}
                    </TripsSection>

                    <TripsSection
                      title="Past Trips"
                      subtitle="Completed and archived journeys."
                    >
                      {pastTrips.length ? (
                        <div>
                          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                            {visiblePastTrips.map((trip) => (
                              <TripCard
                                key={trip.booking.id}
                                trip={trip}
                                primaryLabel="Trip Details"
                                statusOverride={trip.booking.status === 'approved' ? 'completed' : trip.booking.status}
                              />
                            ))}
                          </div>

                          {canLoadMorePast ? (
                            <div className="mt-8 flex justify-center">
                              <button
                                type="button"
                                onClick={() => setVisiblePastCount((count) => count + 6)}
                                className="trip-card-reveal inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/16 bg-white px-6 text-sm font-semibold text-[#121417] transition duration-300 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] hover:text-white active:scale-[0.99]"
                              >
                                Load more trips
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <MiniEmptyState message="No trip history yet." />
                      )}
                    </TripsSection>
                  </div>
                ) : (
                  <EmptyState
                    title="No trips yet."
                    subtitle="Requests, upcoming rides, and completed journeys will appear here."
                  />
                )
              ) : activeTab === 'pending' ? (
                pendingTrips.length ? (
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {pendingTrips.map((trip) => (
                      <TripCard
                        key={trip.booking.id}
                        trip={trip}
                        primaryLabel="View Request"
                        helper="Waiting for owner approval."
                        statusOverride="pending"
                        onMessageOwner={() => handleMessageOwner(trip)}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="No pending requests right now."
                    subtitle="You're all caught up. Search nearby cars to start your next request."
                  />
                )
              ) : activeTab === 'upcoming' ? (
                upcomingTrips.length ? (
                  <div className="space-y-5">
                    {nextRideTrip ? (
                      <NextRideCard
                        trip={nextRideTrip}
                        countdown={startsInCopy(nextRideTrip.booking.startDate)}
                        onMessageOwner={() => handleMessageOwner(nextRideTrip)}
                      />
                    ) : null}

                    {remainingUpcoming.length > 0 ? (
                      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                        {remainingUpcoming.map((trip) => (
                          <TripCard
                            key={trip.booking.id}
                            trip={trip}
                            primaryLabel="View Trip"
                            statusOverride="approved"
                            onMessageOwner={() => handleMessageOwner(trip)}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <EmptyState
                    title="No approved trips yet - let's find your next ride."
                    subtitle="Once owners approve your requests, your upcoming trips will appear here."
                  />
                )
              ) : pastTrips.length ? (
                <div>
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {visiblePastTrips.map((trip) => (
                      <TripCard
                        key={trip.booking.id}
                        trip={trip}
                        primaryLabel="Trip Details"
                        statusOverride={trip.booking.status === 'approved' ? 'completed' : trip.booking.status}
                      />
                    ))}
                  </div>

                  {canLoadMorePast ? (
                    <div className="mt-8 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setVisiblePastCount((count) => count + 6)}
                        className="trip-card-reveal inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/16 bg-white px-6 text-sm font-semibold text-[#121417] transition duration-300 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] hover:text-white active:scale-[0.99]"
                      >
                        Load more trips
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <EmptyState
                  title="No trip history yet."
                  subtitle="Completed journeys and trip details will appear here."
                />
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

