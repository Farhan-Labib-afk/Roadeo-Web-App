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
  Star,
  UserCircle2,
  X,
  XCircle,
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
import { useAuth } from '../context/authShared';
import { fetchRenteeBookings, cancelBookingRequest } from '../services/bookingService';
import {
  buildCreateConversationPayloadForBooking,
  fetchConversations,
  getOrCreateConversation,
  MessagingServiceError,
  type MessagingParticipantContext,
} from '../services/messagingService';
import { buildInboxPath } from '../services/messagingNavigation';
import { getFallbackImage } from '../services/carInventoryService';
import { readAuthToken } from '../services/authStorage';
import { fetchBookingReviewStatus, submitReview } from '../services/reviewService';
import type { Booking, BookingStatus, Car as CarType } from '../types';
import { toast } from 'sonner';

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

const EMPTY_TRIPS: TripRecord[] = [];

function isTripsTab(value: string | null): value is TripsTab {
  return value === 'all' || value === 'pending' || value === 'upcoming' || value === 'past';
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

function buildTripRecords(bookings: Booking[]): TripRecord[] {
  return bookings.map((booking, index) => {
    const car = booking.car;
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

async function fetchRenteeTrips(renteeId: string): Promise<TripRecord[]> {
  if (!renteeId) return [];
  const backendBookings = await fetchRenteeBookings();
  return buildTripRecords(backendBookings);
}

export function RenteeTrips() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout, isAuthReady } = useAuth();
  const participantContext = useMemo<MessagingParticipantContext | null>(() => {
    if (!user) {
      return null;
    }

    return {
      currentUserId: user.id,
      currentUserName: user.name,
      activeRole: 'rentee',
    };
  }, [user]);

  const [isScrolled, setIsScrolled] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [visiblePastCount, setVisiblePastCount] = useState(6);
  const [reviewedBookings, setReviewedBookings] = useState<Set<string>>(new Set());
  const [reviewModal, setReviewModal] = useState<TripRecord | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthReady) return;
    if (!user) navigate('/login?mode=rent');
  }, [isAuthReady, navigate, user]);

  useEffect(() => {
    if (!participantContext) {
      Promise.resolve().then(() => setUnreadCount(0));
      return;
    }

    if (!readAuthToken()) {
      Promise.resolve().then(() => setUnreadCount(0));
      return;
    }

    let cancelled = false;
    const updateUnread = async () => {
      try {
        const conversations = await fetchConversations({ participantContext });
        if (cancelled) return;

        const total = conversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0);
        setUnreadCount(total);
      } catch {
        // Keep the last successful unread count if background refresh fails.
      }
    };

    void updateUnread();
    const intervalId = window.setInterval(() => {
      void updateUnread();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [participantContext]);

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
    setVisiblePastCount(6);
    params.set('tab', tab);
    setSearchParams(params);
  };

  const tripsQuery = useQuery({
    queryKey: ['rentee_trips_library', user?.id || 'guest'],
    queryFn: () => fetchRenteeTrips(user?.id || ''),
    enabled: !!user,
  });

  const allTrips = tripsQuery.data ?? EMPTY_TRIPS;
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

  // Check which completed bookings already have reviews
  useEffect(() => {
    const completedTrips = pastTrips.filter((t) => t.booking.status === 'completed');
    if (completedTrips.length === 0) return;

    let cancelled = false;
    const check = async () => {
      const checked = new Set<string>();
      await Promise.all(
        completedTrips.map(async (trip) => {
          try {
            const status = await fetchBookingReviewStatus(trip.booking.id);
            if (status.reviewed) checked.add(trip.booking.id);
          } catch {
            // fail silently — button stays visible
          }
        })
      );
      if (!cancelled) setReviewedBookings(checked);
    };
    void check();
    return () => { cancelled = true; };
  }, [pastTrips]);

  const handleReviewSubmit = async (bookingId: string, rating: number, comment: string) => {
    try {
      await submitReview(bookingId, rating, comment);
      setReviewedBookings((prev) => new Set(prev).add(bookingId));
      setReviewModal(null);
      toast.success('Review submitted! Thanks for your feedback.');
      void tripsQuery.refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to submit review';
      toast.error(message);
    }
  };

  const handleCancelTrip = async (bookingId: string) => {
    if (cancellingId) return;
    setCancellingId(bookingId);
    try {
      await cancelBookingRequest(bookingId);
      toast.success('Booking cancelled successfully.');
      void tripsQuery.refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to cancel booking';
      toast.error(message);
    } finally {
      setCancellingId(null);
    }
  };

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
  }, [user]);

  const handleLogout = () => {
    logout();
    navigate('/login?mode=rent');
  };

  const renteeInboxHref = buildInboxPath('rentee');

  const handleMessageOwner = (trip: TripRecord) => {
    if (!user) {
      navigate('/login?mode=rent');
      return;
    }

    if (!participantContext || !readAuthToken()) {
      toast.error('Sign in again to message this owner.');
      return;
    }

    void (async () => {
      try {
        const conversation = await getOrCreateConversation(
          buildCreateConversationPayloadForBooking(trip.booking),
        );
        navigate(buildInboxPath('rentee', conversation.id, { carId: trip.booking.carId }));
      } catch (error) {
        if (error instanceof MessagingServiceError) {
          if (error.status === 401) {
            toast.error('Sign in again to message this owner.');
            return;
          }

          if (error.status === 403) {
            toast.error('You are not allowed to message this owner right now.');
            return;
          }

          toast.error(error.message || 'Could not open this conversation right now.');
          return;
        }

        toast.error('Could not open this conversation right now.');
      }
    })();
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
                to={renteeInboxHref}
                className="relative inline-flex h-10 items-center justify-center gap-2 rounded-full border border-current/25 bg-white/10 px-4 text-sm font-medium transition hover:scale-[1.03]"
                aria-label={unreadCount > 0 ? `Messages, ${unreadCount} unread` : 'Messages'}
              >
                <Inbox className="size-4" />
                <span>Messages</span>
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[10px] font-semibold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-current/25 bg-white/10 transition hover:scale-[1.03]"
                    aria-label="Notifications"
                  >
                    <Bell className="size-4" />
                    {pendingTrips.length + upcomingTrips.length > 0 && (
                      <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[10px] font-semibold text-white">
                        {pendingTrips.length + upcomingTrips.length > 9 ? '9+' : pendingTrips.length + upcomingTrips.length}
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
                  {pendingTrips.length === 0 && upcomingTrips.length === 0 && (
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
                    onSelect={() => navigate(renteeInboxHref)}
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
                              onCancel={() => handleCancelTrip(nextRideTrip.booking.id)}
                              isCancelling={cancellingId === nextRideTrip.booking.id}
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
                                  onCancel={() => handleCancelTrip(trip.booking.id)}
                                  isCancelling={cancellingId === trip.booking.id}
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
                                statusOverride={trip.booking.status}
                                onReview={trip.booking.status === 'completed' ? () => setReviewModal(trip) : undefined}
                                isReviewed={reviewedBookings.has(trip.booking.id)}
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
                        onCancel={() => handleCancelTrip(nextRideTrip.booking.id)}
                        isCancelling={cancellingId === nextRideTrip.booking.id}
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
                        onReview={trip.booking.status === 'completed' ? () => setReviewModal(trip) : undefined}
                        isReviewed={reviewedBookings.has(trip.booking.id)}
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

      {reviewModal && (
        <ReviewModal
          trip={reviewModal}
          onClose={() => setReviewModal(null)}
          onSubmit={(rating, comment) => handleReviewSubmit(reviewModal.booking.id, rating, comment)}
        />
      )}
    </div>
  );
}

function ReviewModal({
  trip,
  onClose,
  onSubmit,
}: {
  trip: TripRecord;
  onClose: () => void;
  onSubmit: (rating: number, comment: string) => void;
}) {
  const [rating, setRating] = useState(0);
  const [hoveredStar, setHoveredStar] = useState(0);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (rating === 0) {
      toast.error('Please select a star rating.');
      return;
    }
    setIsSubmitting(true);
    onSubmit(rating, comment);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0 bg-[#121417]/50 backdrop-blur-sm" />
      <div
        className="relative w-full max-w-md rounded-[2rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_32px_72px_rgba(18,20,23,0.22)] sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 rounded-full p-1 text-[#2C2F33]/50 transition hover:text-[#121417]"
        >
          <X className="size-5" />
        </button>

        <h3 className="text-xl font-semibold text-[#121417]">Leave a Review</h3>
        <p className="mt-1 text-sm text-[#2C2F33]/60">{trip.title}</p>
        <p className="text-xs text-[#2C2F33]/40">
          {formatDateRange(trip.booking.startDate, trip.booking.endDate)}
        </p>

        <div className="mt-6">
          <p className="mb-2 text-sm font-medium text-[#2C2F33]">How was your experience?</p>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onMouseEnter={() => setHoveredStar(star)}
                onMouseLeave={() => setHoveredStar(0)}
                onClick={() => setRating(star)}
                className="rounded-lg p-1 transition hover:scale-110"
              >
                <Star
                  className={`size-8 transition ${
                    star <= (hoveredStar || rating)
                      ? 'fill-[#D85C2F] text-[#D85C2F]'
                      : 'fill-[#2C2F33]/10 text-[#2C2F33]/20'
                  }`}
                />
              </button>
            ))}
          </div>
          {rating > 0 && (
            <p className="mt-1 text-xs text-[#2C2F33]/50">
              {rating === 1 ? 'Poor' : rating === 2 ? 'Fair' : rating === 3 ? 'Good' : rating === 4 ? 'Great' : 'Excellent'}
            </p>
          )}
        </div>

        <div className="mt-5">
          <label htmlFor="review-comment" className="mb-1.5 block text-sm font-medium text-[#2C2F33]">
            Comment (optional)
          </label>
          <textarea
            id="review-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share details about your rental experience..."
            maxLength={1000}
            rows={4}
            className="w-full resize-none rounded-xl border border-[#2C2F33]/16 bg-[#FFF7EF]/50 px-4 py-3 text-sm text-[#121417] placeholder:text-[#2C2F33]/36 focus:border-[#D85C2F]/50 focus:outline-none focus:ring-2 focus:ring-[#D85C2F]/20"
          />
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-[#2C2F33]/16 bg-white py-3 text-sm font-semibold text-[#121417] transition hover:border-[#121417] hover:bg-[#121417] hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={rating === 0 || isSubmitting}
            className="flex-1 rounded-full border border-[#D85C2F] bg-[#D85C2F] py-3 text-sm font-semibold text-white transition hover:border-[#121417] hover:bg-[#121417] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Submitting...' : 'Submit Review'}
          </button>
        </div>
      </div>
    </div>
  );
}

function TripsTabButton({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`trip-tab-item inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-full px-3 text-sm font-semibold transition-colors ${
        active ? 'bg-[#121417] text-white shadow' : 'text-[#2C2F33]/76 hover:bg-[#F4EFE8]'
      }`}
    >
      <span>{label}</span>
      <span className={`${active ? 'text-white/78' : 'text-[#2C2F33]/58'}`}>({count})</span>
    </button>
  );
}

function TripsSection({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="trip-card-reveal">
        <h2 className="text-2xl font-semibold text-[#121417]">{title}</h2>
        <p className="mt-1 text-sm text-[#2C2F33]/70">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}

function MiniEmptyState({ message }: { message: string }) {
  return (
    <div className="trip-card-reveal rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] px-5 py-6 text-sm text-[#2C2F33]/72 shadow-[0_14px_36px_rgba(18,20,23,0.06)]">
      {message}
    </div>
  );
}

function TripCard({
  trip,
  primaryLabel,
  statusOverride,
  helper,
  onMessageOwner,
  onCancel,
  isCancelling,
  onReview,
  isReviewed,
}: {
  trip: TripRecord;
  primaryLabel: string;
  statusOverride?: BookingStatus;
  helper?: string;
  onMessageOwner?: () => void;
  onCancel?: () => void;
  isCancelling?: boolean;
  onReview?: () => void;
  isReviewed?: boolean;
}) {
  const badgeStatus = statusOverride || trip.booking.status;
  const tripHref = buildTripHref(trip);
  const showReview = onReview && (badgeStatus === 'completed') && !isReviewed;

  return (
    <article className="trip-card-reveal overflow-hidden rounded-[2rem] border border-[#2C2F33]/12 bg-white shadow-[0_18px_46px_rgba(18,20,23,0.1)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_26px_56px_rgba(18,20,23,0.16)]">
      <div className="relative h-52 overflow-hidden">
        <img src={trip.imageUrl} alt={trip.title} loading="lazy" className="h-full w-full object-cover transition duration-500 hover:scale-[1.03]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#121417]/58 via-[#121417]/10 to-transparent" />
        <span
          className={`absolute bottom-4 left-4 inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusBadgeClass(
            badgeStatus
          )}`}
        >
          {statusLabel(badgeStatus)}
        </span>
        {isReviewed && (
          <span className="absolute bottom-4 right-4 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            <Star className="size-3 fill-emerald-500 text-emerald-500" />
            Reviewed
          </span>
        )}
      </div>

      <div className="space-y-4 px-5 py-5">
        <div>
          <h3 className="text-lg font-semibold leading-tight text-[#121417]">{trip.title}</h3>
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-[#2C2F33]/72">
            <MapPin className="size-4 text-[#D85C2F]" />
            {trip.location}
          </p>
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-[#2C2F33]/72">
            <CalendarRange className="size-4 text-[#D85C2F]" />
            {formatDateRange(trip.booking.startDate, trip.booking.endDate)}
          </p>
        </div>

        {helper ? <p className="text-sm text-[#2C2F33]/68">{helper}</p> : null}

        <div className="grid gap-2 sm:grid-cols-2">
          <Link
            to={tripHref}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-4 text-sm font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] active:scale-[0.99]"
          >
            {primaryLabel}
          </Link>

          {showReview ? (
            <button
              type="button"
              onClick={onReview}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#D85C2F]/30 bg-[#FFF7EF] px-4 text-sm font-semibold text-[#D85C2F] transition duration-300 hover:-translate-y-0.5 hover:border-[#D85C2F] hover:bg-[#D85C2F] hover:text-white active:scale-[0.99]"
            >
              <Star className="size-4" />
              Leave Review
            </button>
          ) : onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              disabled={isCancelling}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-600 transition duration-300 hover:-translate-y-0.5 hover:border-red-500 hover:bg-red-500 hover:text-white active:scale-[0.99] disabled:opacity-50"
            >
              <XCircle className="size-4" />
              {isCancelling ? 'Cancelling...' : 'Cancel'}
            </button>
          ) : onMessageOwner ? (
            <button
              type="button"
              onClick={onMessageOwner}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#2C2F33]/16 bg-[#FFF7EF] px-4 text-sm font-semibold text-[#121417] transition duration-300 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] hover:text-white active:scale-[0.99]"
            >
              <MessageCircle className="size-4" />
              Message Owner
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function NextRideCard({
  trip,
  countdown,
  onMessageOwner,
  onCancel,
  isCancelling,
}: {
  trip: TripRecord;
  countdown: string;
  onMessageOwner: () => void;
  onCancel?: () => void;
  isCancelling?: boolean;
}) {
  const tripHref = buildTripHref(trip);

  return (
    <article className="trip-card-reveal overflow-hidden rounded-[2.4rem] border border-[#D85C2F]/28 bg-[#FFF7EF] shadow-[0_24px_58px_rgba(18,20,23,0.12)]">
      <div className="grid gap-0 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="relative h-64 overflow-hidden lg:h-full">
          <img src={trip.imageUrl} alt={trip.title} loading="lazy" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#121417]/54 via-[#121417]/8 to-transparent" />
          <span className="absolute bottom-4 left-4 rounded-full border border-[#D85C2F]/25 bg-[#D85C2F]/16 px-3 py-1 text-xs font-semibold text-[#F4EFE8]">
            Approved
          </span>
        </div>

        <div className="flex flex-col justify-between p-6 sm:p-7">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-[#2C2F33]/62">Next ride</p>
            <h3 className="mt-2 text-3xl font-semibold leading-tight text-[#121417] sm:text-4xl">{trip.title}</h3>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#D85C2F]/30 bg-[#D85C2F]/12 px-3 py-1 text-xs font-semibold text-[#D85C2F]">
              <Clock3 className="size-3.5" />
              {countdown}
            </p>
            <p className="mt-4 inline-flex items-center gap-1.5 text-sm text-[#2C2F33]/74">
              <MapPin className="size-4 text-[#D85C2F]" />
              {trip.location}
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-[#2C2F33]/74">
              <CalendarRange className="size-4 text-[#D85C2F]" />
              {formatDateRange(trip.booking.startDate, trip.booking.endDate)}
            </p>
          </div>

          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <Link
              to={tripHref}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-4 text-sm font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] active:scale-[0.99]"
            >
              View Trip
            </Link>
            <button
              type="button"
              onClick={onMessageOwner}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#2C2F33]/16 bg-white px-4 text-sm font-semibold text-[#121417] transition duration-300 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] hover:text-white active:scale-[0.99]"
            >
              <MessageCircle className="size-4" />
              Message Owner
            </button>
            {onCancel ? (
              <button
                type="button"
                onClick={onCancel}
                disabled={isCancelling}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-600 transition duration-300 hover:-translate-y-0.5 hover:border-red-500 hover:bg-red-500 hover:text-white active:scale-[0.99] disabled:opacity-50 sm:col-span-2"
              >
                <XCircle className="size-4" />
                {isCancelling ? 'Cancelling...' : 'Cancel Booking'}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}

function TripsLoadingState() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="trip-card-reveal animate-pulse overflow-hidden rounded-[2rem] border border-[#2C2F33]/10 bg-white"
        >
          <div className="h-52 bg-[#2C2F33]/10" />
          <div className="space-y-3 px-5 py-5">
            <div className="h-5 w-3/4 rounded bg-[#2C2F33]/12" />
            <div className="h-4 w-1/2 rounded bg-[#2C2F33]/10" />
            <div className="h-4 w-2/3 rounded bg-[#2C2F33]/10" />
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="h-11 rounded-full bg-[#2C2F33]/10" />
              <div className="h-11 rounded-full bg-[#2C2F33]/10" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="trip-card-reveal rounded-[2.2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] px-6 py-10 text-center shadow-[0_18px_44px_rgba(18,20,23,0.08)]">
      <div className="mx-auto mb-4 inline-flex rounded-2xl border border-[#D85C2F]/22 bg-[#D85C2F]/12 p-3 text-[#D85C2F]">
        <Car className="size-5" />
      </div>
      <h3 className="text-2xl font-semibold text-[#121417]">{title}</h3>
      <p className="mx-auto mt-3 max-w-xl text-sm text-[#2C2F33]/74">{subtitle}</p>
      <div className="mt-6 flex flex-col items-center justify-center gap-2 sm:flex-row">
        <Link
          to="/rentee/search"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] active:scale-[0.99]"
        >
          Search Cars
        </Link>
        <Link
          to="/rentee/search"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/16 bg-white px-5 text-sm font-semibold text-[#121417] transition duration-300 hover:-translate-y-0.5 hover:border-[#121417] hover:bg-[#121417] hover:text-white active:scale-[0.99]"
        >
          Browse available cars nearby
        </Link>
      </div>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="trip-card-reveal rounded-[2.2rem] border border-[#2C2F33]/12 bg-white px-6 py-10 text-center shadow-[0_18px_44px_rgba(18,20,23,0.08)]">
      <div className="mx-auto mb-4 inline-flex rounded-2xl border border-[#D85C2F]/22 bg-[#D85C2F]/12 p-3 text-[#D85C2F]">
        <RefreshCw className="size-5" />
      </div>
      <h3 className="text-2xl font-semibold text-[#121417]">We could not load your trips right now.</h3>
      <p className="mt-3 text-sm text-[#2C2F33]/74">Please try again in a moment.</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full border border-[#121417] bg-[#121417] px-5 text-sm font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:border-[#D85C2F] hover:bg-[#D85C2F] active:scale-[0.99]"
      >
        Retry
      </button>
    </div>
  );
}
