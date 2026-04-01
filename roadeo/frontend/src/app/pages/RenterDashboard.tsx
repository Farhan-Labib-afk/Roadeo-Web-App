import { Link, useNavigate } from 'react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  Car,
  CheckCircle2,
  ChevronDown,
  Clock,
  Image as ImageIcon,
  LogOut,
  MapPin,
  MessageCircle,
  PlusCircle,
  Plus,
  ShieldCheck,
  SlidersVertical,
  SlidersHorizontal,
  Target,
  UserCircle2,
  Wallet,
} from 'lucide-react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import { useAuth } from '../context/authShared';
import {
  approveBookingRequest,
  BookingServiceError,
  fetchOwnerBookings,
  mirrorLegacyStoredBooking,
  readLegacyStoredOwnerBookings,
  rejectBookingRequest,
} from '../services/bookingService';
import {
  fetchConversations,
  type MessagingParticipantContext,
} from '../services/messagingService';
import { buildInboxPath } from '../services/messagingNavigation';
import type { Booking, Car as CarType, Conversation } from '../types';
import { getCars, initializeMockData, saveCar } from '../utils/mockData';
import { toast } from 'sonner';

gsap.registerPlugin(ScrollTrigger);

type ListingStatus = 'Published' | 'Paused' | 'Draft';
type TravelZone = 'City' | 'Province' | 'Cross-province';
type DriverMode = 'With driver option' | 'Without driver';

type ListingView = {
  car: CarType;
  status: ListingStatus;
  imageUrl: string;
  includedKmPerDay: number;
  allowedZone: TravelZone;
  supportsDriver: boolean;
  nextAvailability: string;
};

type RequestView = {
  booking: Booking;
  carTitle: string;
  location: string;
  driverMode: DriverMode;
  tripZone: TravelZone;
  kmBand: string;
  zoneAllowed: boolean;
  kmAllowed: boolean;
  driverAllowed: boolean;
};

type HostingStep = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

const ZONES: TravelZone[] = ['City', 'Province', 'Cross-province'];

const HOSTING_STEPS: HostingStep[] = [
  {
    id: 'create',
    title: 'Create listing',
    description: 'Add your car details and publish with quality photos.',
    icon: Car,
  },
  {
    id: 'rules',
    title: 'Set rules',
    description: 'Set rules for km/day included, travel zone, and with driver option.',
    icon: SlidersHorizontal,
  },
  {
    id: 'review',
    title: 'Review requests',
    description: 'Approve or decline each request based on your comfort.',
    icon: CheckCircle2,
  },
  {
    id: 'earn',
    title: 'Hand off & earn',
    description: 'Hand off the keys and earn on your schedule.',
    icon: Wallet,
  },
];

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

const FALLBACK_IMAGES = [
  'https://images.unsplash.com/photo-1493238792000-8113da705763?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1542282088-fe8426682b8f?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1551830820-330a71b99659?auto=format&fit=crop&w=1200&q=80',
];

const DAY_MS = 24 * 60 * 60 * 1000;
const BOOKING_AUTH_TOKEN_STORAGE_KEYS = ['roadeo_auth_token', 'roadeo_token'] as const;

function hash(value: string): number {
  let out = 0;
  for (let i = 0; i < value.length; i += 1) out = (out * 31 + value.charCodeAt(i)) % 100000;
  return Math.abs(out);
}

function parse(value: string): Date | undefined {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function floorDay(value: Date): Date {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
}

function shortDate(value: string): string {
  const date = parse(value);
  if (!date) return 'Date pending';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
}

function dateRange(start: string, end: string): string {
  return `${shortDate(start)} - ${shortDate(end)}`;
}

function daysBetween(start: string, end: string): number {
  const a = parse(start);
  const b = parse(end);
  if (!a || !b) return 1;
  return Math.max(1, Math.ceil((b.getTime() - a.getTime()) / DAY_MS));
}

function messageTime(value: string): string {
  const date = parse(value);
  if (!date) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function zoneRank(zone: TravelZone): number {
  if (zone === 'City') return 0;
  if (zone === 'Province') return 1;
  return 2;
}

function readFallbackOwnerBookings(ownerId?: string): Booking[] {
  if (!ownerId) return [];
  return readLegacyStoredOwnerBookings(ownerId);
}

function readBookingAuthToken(): string | null {
  for (const key of BOOKING_AUTH_TOKEN_STORAGE_KEYS) {
    const localValue = localStorage.getItem(key);
    if (localValue) return localValue;

    const sessionValue = sessionStorage.getItem(key);
    if (sessionValue) return sessionValue;
  }

  return null;
}

export function RenterDashboard() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const userId = user?.id;
  const userName = user?.name ?? '';
  const participantContext = useMemo<MessagingParticipantContext | null>(() => {
    if (!userId) {
      return null;
    }

    return {
      currentUserId: userId,
      currentUserName: user?.name,
      activeRole: 'renter',
    };
  }, [user?.name, userId]);

  const [isScrolled, setIsScrolled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [cars, setCars] = useState<CarType[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [ownerConversations, setOwnerConversations] = useState<Conversation[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [mutatingBookingId, setMutatingBookingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) navigate('/login');
  }, [navigate, user]);

  const loadOwnerConversationSummaries = useCallback(async () => {
    if (!participantContext) {
      setOwnerConversations([]);
      setUnreadCount(0);
      return;
    }

    const authToken = readBookingAuthToken();
    if (!authToken) {
      setOwnerConversations([]);
      setUnreadCount(0);
      return;
    }

    try {
      const conversations = await fetchConversations({ participantContext });
      setOwnerConversations(conversations);
      setUnreadCount(
        conversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0),
      );
    } catch {
      // Keep the last successful summary snapshot on background fetch failures.
    }
  }, [participantContext]);

  useEffect(() => {
    if (!userId) {
      return;
    }

    initializeMockData();
    let cancelled = false;
    const resetTimer = window.setTimeout(() => setIsLoading(true), 0);
    const timer = window.setTimeout(() => {
      void (async () => {
        const fallbackCars = getCars();
        const fallbackBookings = readFallbackOwnerBookings(userId);

        let resolvedBookings = fallbackBookings;

        try {
          resolvedBookings = await fetchOwnerBookings();
        } catch {
          // Ticket 9 auth migration is not complete yet, so keep a local fallback
          // until owner auth/session is fully backend-backed.
          resolvedBookings = fallbackBookings;
        }

        if (cancelled) return;

        setCars(fallbackCars);
        setBookings(resolvedBookings);
        setIsLoading(false);
      })();
    }, 420);

    return () => {
      cancelled = true;
      window.clearTimeout(resetTimer);
      window.clearTimeout(timer);
    };
  }, [userId]);

  useEffect(() => {
    if (!participantContext) {
      setOwnerConversations([]);
      setUnreadCount(0);
      return;
    }

    const initialTimer = window.setTimeout(() => {
      void loadOwnerConversationSummaries();
    }, 0);
    const intervalId = window.setInterval(() => {
      void loadOwnerConversationSummaries();
    }, 5000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [loadOwnerConversationSummaries, participantContext]);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const ownerListings = useMemo(() => cars.filter((car) => car.ownerId === userId), [cars, userId]);
  const ownerBookings = useMemo(
    () => bookings.filter((booking) => booking.ownerId === userId),
    [bookings, userId]
  );

  const pendingBookings = useMemo(
    () => ownerBookings.filter((booking) => booking.status === 'pending'),
    [ownerBookings]
  );

  const approvedBookings = useMemo(
    () => ownerBookings.filter((booking) => booking.status === 'approved'),
    [ownerBookings]
  );

  const today = useMemo(() => floorDay(new Date()), []);

  const upcomingBookings = useMemo(
    () =>
      approvedBookings
        .filter((booking) => {
          const end = parse(booking.endDate);
          return end ? floorDay(end) >= today : false;
        })
        .sort(
          (a, b) =>
            (parse(a.startDate)?.getTime() ?? Number.POSITIVE_INFINITY) -
            (parse(b.startDate)?.getTime() ?? Number.POSITIVE_INFINITY)
        ),
    [approvedBookings, today]
  );

  const carsById = useMemo(() => new Map(cars.map((car) => [car.id, car])), [cars]);

  const listingViews = useMemo<ListingView[]>(() => {
    return ownerListings.map((car, index) => {
      const seed = hash(car.id);
      const status: ListingStatus = !car.description.trim() || !car.imageUrl.trim() ? 'Draft' : car.available ? 'Published' : 'Paused';
      const includedKmPerDay = 180 + (seed % 4) * 30;
      const allowedZone = ZONES[(seed + 1) % ZONES.length];
      const supportsDriver = seed % 2 === 0;
      const imageUrl = car.imageUrl || FALLBACK_IMAGES[index % FALLBACK_IMAGES.length];

      const nextAvailability =
        status === 'Paused'
          ? 'Paused by you'
          : status === 'Draft'
            ? 'Complete details to publish'
            : (() => {
                const upcoming = approvedBookings
                  .filter((booking) => booking.carId === car.id)
                  .filter((booking) => {
                    const end = parse(booking.endDate);
                    return end ? floorDay(end) >= today : false;
                  })
                  .sort(
                    (a, b) =>
                      (parse(a.startDate)?.getTime() ?? Number.POSITIVE_INFINITY) -
                      (parse(b.startDate)?.getTime() ?? Number.POSITIVE_INFINITY)
                  );
                if (!upcoming.length) return 'Available this week';
                const end = parse(upcoming[0].endDate);
                if (!end) return 'Availability updates soon';
                const openDate = new Date(end);
                openDate.setDate(end.getDate() + 1);
                return `Next open ${shortDate(openDate.toISOString())}`;
              })();

      return { car, status, imageUrl, includedKmPerDay, allowedZone, supportsDriver, nextAvailability };
    });
  }, [approvedBookings, ownerListings, today]);

  const requestViews = useMemo<RequestView[]>(() => {
    return pendingBookings.map((booking) => {
      const car = booking.car ?? carsById.get(booking.carId);
      const seed = hash(`${booking.id}-${booking.renteeId}-${booking.createdAt}`);
      const driverMode: DriverMode = seed % 3 === 0 ? 'With driver option' : 'Without driver';
      const tripZone = ZONES[(seed >> 2) % ZONES.length];
      const kmStart = 90 + (seed % 5) * 30;
      const kmEnd = kmStart + 40;

      const ruleSeed = hash(car?.id || booking.id);
      const includedKm = car ? 180 + (ruleSeed % 4) * 30 : 200;
      const allowedZone = car ? ZONES[(ruleSeed + 1) % ZONES.length] : 'Province';
      const supportsDriver = car ? ruleSeed % 2 === 0 : true;

      return {
        booking,
        carTitle: car ? `${car.make} ${car.model} ${car.year}` : 'Listing pending details',
        location: car?.location || car?.city || 'Location pending',
        driverMode,
        tripZone,
        kmBand: `${kmStart}-${kmEnd} km/day`,
        zoneAllowed: zoneRank(tripZone) <= zoneRank(allowedZone),
        kmAllowed: Math.round((kmStart + kmEnd) / 2) <= includedKm,
        driverAllowed: driverMode === 'Without driver' || supportsDriver,
      };
    });
  }, [carsById, pendingBookings]);

  const hasListings = ownerListings.length > 0;
  const publishedCount = listingViews.filter((item) => item.status === 'Published').length;
  const pausedCount = listingViews.filter((item) => item.status === 'Paused').length;
  const latestRenteeConversations = useMemo(
    () =>
      ownerConversations
        .filter((conversation) => conversation.lastMessage?.senderRole === 'rentee')
        .slice(0, 4),
    [ownerConversations]
  );

  const firstName = userName.split(' ')[0] || 'Owner';
  const initials =
    userName
      ?.split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'OS';

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ctx = gsap.context(() => {
      if (!reduceMotion) {
        gsap.from('.hero-item', {
          y: 34,
          opacity: 0,
          duration: 0.95,
          stagger: 0.12,
          ease: 'power3.out',
        });
      }

      gsap.from('.pill-item', {
        y: 20,
        opacity: 0,
        duration: 0.74,
        stagger: 0.1,
        ease: 'power3.out',
        immediateRender: false,
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '#action-strip', start: 'top 82%', once: true, invalidateOnRefresh: true },
      });

      gsap.from('.request-item', {
        y: 24,
        opacity: 0,
        duration: 0.78,
        stagger: 0.1,
        ease: 'power3.out',
        immediateRender: false,
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '#requests', start: 'top 82%', once: true, invalidateOnRefresh: true },
      });

      gsap.from('.message-item', {
        y: 22,
        opacity: 0,
        duration: 0.76,
        stagger: 0.08,
        ease: 'power3.out',
        immediateRender: false,
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '#latest-messages', start: 'top 84%', once: true, invalidateOnRefresh: true },
      });

      gsap.from('.listing-item', {
        y: 26,
        duration: 0.82,
        stagger: 0.09,
        ease: 'power3.out',
        immediateRender: false,
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '#listings', start: 'top 82%', once: true, invalidateOnRefresh: true },
      });

      gsap.from('.booking-item', {
        y: 16,
        opacity: 0,
        duration: 0.68,
        stagger: 0.08,
        ease: 'power2.out',
        immediateRender: false,
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '#upcoming-bookings', start: 'top 84%', once: true, invalidateOnRefresh: true },
      });

      gsap.from('.host-step', {
        y: 26,
        opacity: 0,
        duration: 0.78,
        stagger: 0.11,
        ease: 'power3.out',
        scrollTrigger: { trigger: '#how-hosting-works', start: 'top 78%' },
      });

      gsap.from('.host-icon', {
        scale: 0.72,
        opacity: 0,
        duration: 0.62,
        stagger: 0.11,
        ease: 'back.out(1.7)',
        scrollTrigger: { trigger: '#how-hosting-works', start: 'top 78%' },
      });
    }, pageRef);

    const refreshId = window.setTimeout(() => ScrollTrigger.refresh(), 260);
    return () => {
      window.clearTimeout(refreshId);
      ctx.revert();
    };
  }, [hasListings, isLoading, latestRenteeConversations.length, listingViews.length, requestViews.length, upcomingBookings.length]);

  const applyUpdatedBooking = useCallback((updated: Booking) => {
    mirrorLegacyStoredBooking(updated);
    setBookings((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
  }, []);

  const handleBookingMutationError = useCallback(
    (error: unknown, fallbackMessage: string) => {
      if (error instanceof BookingServiceError) {
        if (error.status === 401 || error.code === 'UNAUTHORIZED') {
          toast.error('Please sign in again to manage booking requests.');
          navigate('/login');
          return;
        }

        if (error.code === 'FORBIDDEN') {
          toast.error('You are not allowed to update this booking request.');
          return;
        }

        if (error.code === 'INVALID_TRANSITION') {
          toast.error('This booking can no longer be moved to that status.');
          return;
        }

        if (error.code === 'VALIDATION_ERROR') {
          toast.error(error.message || 'This booking update did not pass validation.');
          return;
        }
      }

      toast.error(fallbackMessage);
    },
    [navigate]
  );

  const onDecision = async (booking: Booking, status: 'approved' | 'rejected') => {
    if (mutatingBookingId) return;

    setMutatingBookingId(booking.id);

    const updated: Booking = {
      ...booking,
      status,
      updatedAt: new Date().toISOString(),
      message: status === 'rejected' ? booking.message || 'Request declined by owner' : booking.message,
    };

    try {
      const authToken = readBookingAuthToken();

      if (!authToken) {
        applyUpdatedBooking(updated);
        toast.success(status === 'approved' ? 'Request approved' : 'Request declined');
        return;
      }

      const serverBooking =
        status === 'approved'
          ? await approveBookingRequest(booking.id)
          : await rejectBookingRequest(booking.id, updated.message);

      applyUpdatedBooking(serverBooking);
      toast.success(status === 'approved' ? 'Request approved' : 'Request declined');
    } catch (error) {
      handleBookingMutationError(
        error,
        status === 'approved'
          ? 'Could not approve request. Please try again.'
          : 'Could not decline request. Please try again.'
      );
    } finally {
      setMutatingBookingId((current) => (current === booking.id ? null : current));
    }
  };

  const onToggleListing = (car: CarType) => {
    const updated = { ...car, available: !car.available };
    saveCar(updated);
    setCars((previous) => previous.map((item) => (item.id === car.id ? updated : item)));
    toast.success(updated.available ? 'Listing published' : 'Listing paused');
  };

  const onLogout = () => {
    logout();
    navigate('/login');
  };

  if (!user) return null;

  return (
    <div
      ref={pageRef}
      className="relative overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply" style={{ backgroundImage: NOISE_TEXTURE }} />

      <div className="relative z-20">
        <nav className="pointer-events-none fixed left-1/2 top-5 z-50 w-[94%] max-w-[1240px] -translate-x-1/2 transition-all duration-700">
          <div
            className={`pointer-events-auto rounded-[2.6rem] border px-4 py-3 transition-all duration-700 sm:px-6 ${
              isScrolled
                ? 'border-[#2C2F33]/12 bg-[#F4EFE8]/84 text-[#121417] shadow-[0_24px_56px_rgba(18,20,23,0.22)] backdrop-blur-xl'
                : 'border-white/22 bg-white/[0.07] text-[#F4EFE8] backdrop-blur'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <Link to="/renter/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.14em]">
                <Car className="size-5" />
                ROADEO
                <span className="rounded-full border border-current/25 px-2 py-0.5 text-[10px] uppercase tracking-[0.16em]">Owner Studio</span>
              </Link>

              <div className="hidden items-center gap-5 lg:flex">
                <a href="#top" className="text-sm font-medium transition-colors hover:text-[#D85C2F]">Dashboard</a>
                <Link to="/renter/listings" className="text-sm font-medium transition-colors hover:text-[#D85C2F]">Listings</Link>
                <Link to="/renter/bookings" className="text-sm font-medium transition-colors hover:text-[#D85C2F]">Bookings</Link>
                <Link to="/renter/messages" className="text-sm font-medium transition-colors hover:text-[#D85C2F]">Messages</Link>
              </div>

              <div className="flex items-center gap-2 sm:gap-3">
                <MagneticLink to="/rentee/dashboard" tone="switch">Rent a Car</MagneticLink>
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
                        onSelect={() => navigate('/renter/messages')}
                      >
                        {unreadCount} unread message{unreadCount > 1 ? 's' : ''}
                      </DropdownMenuItem>
                    )}
                    {requestViews.length > 0 && (
                      <DropdownMenuItem
                        className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                        onSelect={() => {
                          const section = document.getElementById('requests');
                          if (section) {
                            section.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            return;
                          }
                          navigate('/renter/dashboard#requests');
                        }}
                      >
                        {requestViews.length} request{requestViews.length > 1 ? 's' : ''} need approval
                      </DropdownMenuItem>
                    )}
                    {upcomingBookings.length > 0 && (
                      <DropdownMenuItem
                        className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                        onSelect={() => {
                          const section = document.getElementById('upcoming-bookings');
                          if (section) {
                            section.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            return;
                          }
                          navigate('/renter/dashboard#upcoming-bookings');
                        }}
                      >
                        {upcomingBookings.length} upcoming approved booking{upcomingBookings.length > 1 ? 's' : ''}
                      </DropdownMenuItem>
                    )}
                    {unreadCount === 0 && requestViews.length === 0 && upcomingBookings.length === 0 && (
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
                          <p className="text-xs text-muted-foreground">Renter</p>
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
                      onSelect={() => navigate('/')}
                    >
                      About
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => {
                        const section = document.getElementById('support');
                        if (section) {
                          section.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          return;
                        }
                        navigate('/renter/dashboard#support');
                      }}
                    >
                      Support
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#D85C2F] focus:bg-[#D85C2F]/14 focus:text-[#D85C2F]"
                      onSelect={onLogout}
                    >
                      <LogOut className="mr-2 size-4" />
                      Logout
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden">
              <MobileChip href="#top">Dashboard</MobileChip>
              <MobileRoute to="/renter/listings">Listings</MobileRoute>
              <MobileRoute to="/renter/bookings">Bookings</MobileRoute>
              <MobileRoute to="/renter/messages">Messages</MobileRoute>
            </div>
          </div>
        </nav>

        <section
          id="top"
          className={`relative overflow-hidden px-4 pt-36 sm:px-6 sm:pt-40 ${
            hasListings ? 'pb-20 sm:pb-24' : 'pb-16'
          }`}
        >
          <div className="absolute inset-0 overflow-hidden rounded-b-[3rem]">
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{
                backgroundImage:
                  'url("https://images.unsplash.com/photo-1626931553491-55e7b0453e27?q=80&w=1331&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D")',
              }}
            />
            <div className="absolute inset-0 bg-[#121417]/72 mix-blend-multiply" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#121417] via-[#121417]/56 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#121417]/88 via-[#121417]/32 to-transparent" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_82%_16%,rgba(216,92,47,0.28),transparent_50%)]" />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#F4EFE8]/42" />
          </div>

          <div className="relative mx-auto w-[min(100%,1200px)]">
            <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
              <div className="hero-item max-w-2xl text-[#F4EFE8] lg:self-start lg:pt-12">
                <p className="mb-4 text-xs uppercase tracking-[0.14em] text-[#F4EFE8]/70">Owner dashboard</p>
                <p className="mb-3 text-2xl sm:text-3xl">Welcome back, {firstName}.</p>
                <h1 className="text-5xl font-semibold leading-[0.96] tracking-tight sm:text-6xl">
                  Your car,
                  <br />
                  <span className="[font-family:'Cormorant_Garamond',serif] text-[#D85C2F] italic">your rules.</span>
                </h1>
                <p className="mt-6 max-w-xl text-base text-[#F4EFE8]/82 sm:text-lg">Approve requests, set availability, and earn on your schedule.</p>
              </div>

              {!hasListings ? (
                <div className="hero-item">
                  <NewOwnerOnboardingCard />
                </div>
              ) : (
                <div className="hero-item rounded-[2.3rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-6 text-[#121417] shadow-[0_24px_56px_rgba(18,20,23,0.14)] sm:p-7">
                  <p className="text-xs uppercase tracking-[0.14em] text-[#2C2F33]/66">Today in your studio</p>
                  <h2 className="mt-3 text-3xl leading-tight">Your next actions are ready.</h2>
                  <p className="mt-3 text-sm text-[#2C2F33]/76">Requests first, listings second, bookings third.</p>
                  <div className="mt-5 grid grid-cols-3 gap-2">
                    <Metric label="Requests" value={requestViews.length} />
                    <Metric label="Trips" value={upcomingBookings.length} />
                    <Metric label="Listings" value={ownerListings.length} />
                  </div>
                  <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                    <MagneticAnchor href="#requests" tone="accent" className="w-full sm:flex-1">Review requests</MagneticAnchor>
                    <MagneticLink to="/renter/listings/new" tone="sand" className="w-full sm:flex-1">Add a car</MagneticLink>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {!hasListings ? (
          <>
            <section className="px-4 pb-20 pt-8 sm:px-6 sm:pt-10">
              <div className="mx-auto w-[min(100%,1200px)]">
                <p className="mb-3 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">Why owners love Roadeo</p>
                <h2 className="max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">A calm, clear way to host on your terms.</h2>

                <div className="mt-8 grid gap-4 md:grid-cols-3">
                  <TrustCard icon={ShieldCheck} title="Approve every booking" copy="You review each request before anything is confirmed." />
                  <TrustCard icon={SlidersHorizontal} title="Set rules your way" copy="Control travel zone allowed, with driver option, and km/day included." />
                  <TrustCard icon={Wallet} title="Pause anytime" copy="Turn availability on or off in seconds when plans change." />
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            <section id="action-strip" className="px-4 pb-12 pt-4 sm:px-6 sm:pt-6">
              <div className="mx-auto w-[min(100%,1200px)]">
                <div className="-mx-4 overflow-x-auto overflow-y-hidden px-4 pb-3 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                  <div className="flex min-w-full gap-4 md:grid md:grid-cols-3">
                    <ActionPill title="Pending Requests" count={requestViews.length} helper="needs your approval" />
                    <ActionPill title="Upcoming Trips" count={upcomingBookings.length} helper={`next trip ${upcomingBookings[0] ? shortDate(upcomingBookings[0].startDate) : 'No trip yet'}`} />
                    <ActionPill title="Active Listings" count={ownerListings.length} helper={`${publishedCount} published, ${pausedCount} paused`} />
                  </div>
                </div>
              </div>
            </section>

            <section id="requests" className="px-4 pb-12 sm:px-6">
              <div className="mx-auto w-[min(100%,1200px)]">
                <div className="mb-5 flex items-end justify-between gap-4">
                  <div>
                    <p className="mb-2 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">Requests</p>
                    <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">Pending requests</h2>
                  </div>
                  <Link to="/renter/bookings" className="text-sm font-medium text-[#D85C2F] transition-colors hover:text-[#121417]">View all requests</Link>
                </div>

                {isLoading ? (
                  <div className="space-y-4">
                    {Array.from({ length: 2 }).map((_, index) => (
                      <RequestSkeleton key={index} />
                    ))}
                  </div>
                ) : requestViews.length ? (
                  <div className="space-y-4">
                    {requestViews.map((request) => (
                      <article key={request.booking.id} className="request-item rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-5 shadow-[0_20px_46px_rgba(18,20,23,0.08)] sm:p-6">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <p className="text-xs uppercase tracking-[0.13em] text-[#2C2F33]/62">Pending request</p>
                            <h3 className="mt-2 text-2xl font-semibold leading-tight">{request.booking.renteeName}</h3>
                            <p className="mt-1 text-sm text-[#2C2F33]/72">{request.carTitle}</p>
                          </div>
                          <div className="rounded-full border border-[#D85C2F]/24 bg-[#D85C2F]/12 px-3 py-1 text-xs font-medium text-[#D85C2F]">needs your approval</div>
                        </div>

                        <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
                          <DataPill icon={Calendar} label="Dates" value={dateRange(request.booking.startDate, request.booking.endDate)} />
                          <DataPill icon={Clock} label="Trip length" value={`${daysBetween(request.booking.startDate, request.booking.endDate)} days`} />
                          <DataPill icon={Car} label="Driver mode" value={request.driverMode} />
                          <DataPill icon={MapPin} label="Trip zone" value={request.tripZone} />
                          <DataPill icon={SlidersHorizontal} label="Daily km estimate" value={request.kmBand} />
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2 text-xs">
                          <FitCheckPill ok={request.zoneAllowed} okLabel="Zone allowed" warnLabel="Zone outside your rules" />
                          <FitCheckPill ok={request.kmAllowed} okLabel="Km/day included" warnLabel="Km may exceed included" />
                          <FitCheckPill ok={request.driverAllowed} okLabel="Driver supported" warnLabel="Driver option not enabled" />
                        </div>

                        <p className="mt-4 text-xs text-[#2C2F33]/62">Pickup area: {request.location}</p>

                        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                          <MagneticButton onClick={() => onDecision(request.booking, 'approved')} tone="accent" className="w-full sm:flex-1">
                            {mutatingBookingId === request.booking.id ? 'Updating...' : 'Approve'}
                          </MagneticButton>
                          <MagneticButton onClick={() => onDecision(request.booking, 'rejected')} tone="sand" className="w-full sm:flex-1">
                            {mutatingBookingId === request.booking.id ? 'Updating...' : 'Decline'}
                          </MagneticButton>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-6 shadow-[0_18px_42px_rgba(18,20,23,0.08)]">
                    <p className="text-base font-medium text-[#121417]">No pending requests right now.</p>
                    <p className="mt-2 text-sm text-[#2C2F33]/75">Keep your listing live and requests will show up here for quick approval.</p>
                  </div>
                )}
              </div>
            </section>

            <section id="latest-messages" className="px-4 pb-12 sm:px-6">
              <div className="mx-auto w-[min(100%,1200px)]">
                <div className="mb-5 flex items-end justify-between gap-4">
                  <div>
                    <p className="mb-2 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">Messages</p>
                    <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">Latest from rentees</h2>
                  </div>
                  <Link to="/renter/messages" className="text-sm font-medium text-[#D85C2F] transition-colors hover:text-[#121417]">
                    View all messages
                  </Link>
                </div>

                {isLoading ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <MessageSkeleton />
                    <MessageSkeleton />
                  </div>
                ) : latestRenteeConversations.length ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {latestRenteeConversations.map((conversation) => {
                      const lastMessage = conversation.lastMessage;
                      if (!lastMessage) return null;

                      return (
                        <article key={conversation.id} className="message-item rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-5 shadow-[0_18px_42px_rgba(18,20,23,0.08)] sm:p-6">
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-xs uppercase tracking-[0.13em] text-[#2C2F33]/62">From rentee</p>
                              <h3 className="mt-2 text-xl font-semibold leading-tight text-[#121417]">{conversation.participants.renteeName}</h3>
                              <p className="mt-1 text-sm text-[#2C2F33]/72">{conversation.carInfo || 'Your listing'}</p>
                            </div>
                            <div className="text-right">
                              {conversation.unreadCount > 0 && (
                                <span className="inline-flex items-center rounded-full border border-[#D85C2F]/30 bg-[#D85C2F]/12 px-2.5 py-1 text-xs font-medium text-[#D85C2F]">
                                  {conversation.unreadCount} unread
                                </span>
                              )}
                              <p className="mt-2 text-xs text-[#2C2F33]/58">{messageTime(lastMessage.createdAt)}</p>
                            </div>
                          </div>

                          <p className="mt-4 text-sm text-[#2C2F33]/78">{lastMessage.content}</p>

                          <div className="mt-5 flex items-center justify-between gap-3">
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
                              latest message from rentee
                            </span>
                            <Link
                              to={buildInboxPath('renter', conversation.id, { carId: conversation.carId })}
                              className="inline-flex items-center gap-1 rounded-full border border-[#2C2F33]/14 bg-white px-3 py-1.5 text-xs font-medium text-[#121417] transition-colors hover:border-[#D85C2F]/36 hover:text-[#D85C2F]"
                            >
                              Open thread
                              <ArrowRight className="size-3.5" />
                            </Link>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-6 shadow-[0_18px_42px_rgba(18,20,23,0.08)]">
                    <p className="text-base font-medium text-[#121417]">No new messages from rentees.</p>
                    <p className="mt-2 text-sm text-[#2C2F33]/75">When rentees send messages, the latest threads appear here for quick follow-up.</p>
                  </div>
                )}
              </div>
            </section>

            <section id="listings" className="px-4 pb-12 sm:px-6">
              <div className="mx-auto w-[min(100%,1200px)]">
                <div className="mb-5 flex items-end justify-between gap-4">
                  <div>
                    <p className="mb-2 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">Portfolio</p>
                    <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">Your listings</h2>
                  </div>
                  <MagneticLink to="/renter/listings/new" tone="accent"><Plus className="size-4" />List your car</MagneticLink>
                </div>

                {isLoading ? (
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, index) => (
                      <ListingSkeleton key={index} />
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {listingViews.map((listing) => (
                      <article key={listing.car.id} className="listing-item group overflow-hidden rounded-[2rem] border border-[#2C2F33]/12 bg-white shadow-[0_20px_50px_rgba(18,20,23,0.1)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_26px_58px_rgba(18,20,23,0.16)]">
                        <div className="relative h-52 overflow-hidden">
                          <img src={listing.imageUrl} alt={`${listing.car.make} ${listing.car.model}`} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#121417]/58 via-[#121417]/8 to-transparent" />
                          <span className={`absolute right-4 top-4 rounded-full border px-3 py-1 text-xs font-medium ${listing.status === 'Published' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : listing.status === 'Paused' ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-[#2C2F33]/20 bg-[#F4EFE8] text-[#2C2F33]'}`}>
                            {listing.status}
                          </span>
                          <span className="absolute bottom-4 left-4 rounded-full bg-[#121417]/82 px-3 py-1 text-xs font-medium text-[#F4EFE8] backdrop-blur">${listing.car.pricePerDay}/day</span>
                        </div>

                        <div className="space-y-4 px-5 py-5">
                          <div>
                            <h3 className="text-xl font-semibold">{listing.car.make} {listing.car.model} {listing.car.year}</h3>
                            <p className="mt-1 text-sm text-[#2C2F33]/72">{listing.car.location || listing.car.city}</p>
                          </div>

                          <div className="flex flex-wrap gap-2 text-xs text-[#2C2F33]/78">
                            <span className="rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1">{listing.includedKmPerDay} km/day included</span>
                            <span className="rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1">Travel zone allowed: {listing.allowedZone}</span>
                          </div>

                          <p className="text-xs text-[#2C2F33]/66">{listing.nextAvailability}</p>

                          <div className="grid grid-cols-3 gap-2">
                            <Link to={`/renter/listings/edit/${listing.car.id}`} className="inline-flex items-center justify-center rounded-full border border-[#2C2F33]/14 bg-[#F4EFE8] px-3 py-2 text-xs font-medium text-[#121417] transition-colors hover:border-[#D85C2F]/40 hover:text-[#D85C2F]">Edit</Link>
                            <button type="button" onClick={() => onToggleListing(listing.car)} className="inline-flex items-center justify-center rounded-full border border-[#2C2F33]/14 bg-[#F4EFE8] px-3 py-2 text-xs font-medium text-[#121417] transition-colors hover:border-[#D85C2F]/40 hover:text-[#D85C2F]">
                              {listing.car.available ? 'Pause' : 'Publish'}
                            </button>
                            <Link to={`/renter/car/${listing.car.id}`} className="inline-flex items-center justify-center rounded-full border border-[#2C2F33]/14 bg-[#F4EFE8] px-3 py-2 text-xs font-medium text-[#121417] transition-colors hover:border-[#D85C2F]/40 hover:text-[#D85C2F]">View</Link>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section id="upcoming-bookings" className="px-4 pb-16 sm:px-6">
              <div className="mx-auto w-[min(100%,1200px)]">
                <div className="mb-5">
                  <p className="mb-2 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">Bookings</p>
                  <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">Upcoming bookings</h2>
                </div>

                <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-3 shadow-[0_20px_50px_rgba(18,20,23,0.08)]">
                  {upcomingBookings.length ? (
                    <div className="divide-y divide-[#2C2F33]/10">
                      {upcomingBookings.slice(0, 5).map((booking) => {
                        const car = booking.car ?? carsById.get(booking.carId);
                        return (
                          <article key={booking.id} className="booking-item flex flex-wrap items-center justify-between gap-3 rounded-[1.4rem] bg-white px-4 py-4">
                            <div>
                              <p className="text-sm font-semibold text-[#121417]">{car ? `${car.make} ${car.model} ${car.year}` : 'Your listing'}</p>
                              <p className="mt-1 text-xs text-[#2C2F33]/72">{dateRange(booking.startDate, booking.endDate)}</p>
                              <p className="mt-1 text-xs text-[#2C2F33]/68">Pickup: {car?.location || 'Pickup location set at confirmation'}</p>
                            </div>
                            <Link to="/renter/bookings" className="inline-flex items-center gap-1 rounded-full border border-[#2C2F33]/12 bg-[#F4EFE8] px-3 py-1.5 text-xs font-medium text-[#121417] transition-colors hover:border-[#D85C2F]/36 hover:text-[#D85C2F]">
                              View details
                              <ArrowRight className="size-3.5" />
                            </Link>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-[1.6rem] bg-white px-4 py-6">
                      <p className="text-sm font-medium text-[#121417]">No upcoming approved trips yet.</p>
                      <p className="mt-1 text-sm text-[#2C2F33]/72">Once a request is approved, booking details appear here.</p>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}

        <section id="how-hosting-works" className="px-4 pb-20 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)]">
            <p className="mb-3 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">How it Works for Owners</p>
            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">How hosting works</h2>

            <div className="-mx-4 mt-8 flex gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
              {HOSTING_STEPS.map((step) => (
                <article key={step.id} className="host-step min-w-[76vw] rounded-[2rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_20px_48px_rgba(18,20,23,0.08)] sm:min-w-[55vw] md:min-w-0">
                  <div className="host-icon inline-flex rounded-2xl bg-[#D85C2F]/14 p-3 text-[#D85C2F]"><step.icon className="size-5" /></div>
                  <h3 className="mt-5 text-xl font-semibold">{step.title}</h3>
                  <p className="mt-3 text-sm text-[#2C2F33]/75">{step.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="support" className="px-4 pb-24 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)] rounded-[2.6rem] bg-[#121417] px-6 py-9 text-[#F4EFE8] shadow-[0_26px_64px_rgba(18,20,23,0.3)] sm:px-8 sm:py-10">
            <p className="text-xs uppercase tracking-[0.14em] text-[#F4EFE8]/66">Owner reassurance</p>
            <p className="mt-3 text-3xl leading-tight sm:text-4xl">You stay in control.</p>
            <p className="mt-3 max-w-3xl text-base text-[#F4EFE8]/82 sm:text-lg">Approve every booking. Clear rules and support when you need it.</p>

            <div className="mt-8 grid gap-3 md:grid-cols-3">
              <SupportPill icon={ShieldCheck} title="You stay in control" copy="Set rules and approve each request before trip handoff." />
              <SupportPill icon={CheckCircle2} title="Approve every booking" copy="Nothing is confirmed unless you say yes." />
              <SupportPill icon={MessageCircle} title="Support when you need it" copy="Owner support is available before and during trips." />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function NewOwnerOnboardingCard() {
  return (
    <div className="relative overflow-hidden rounded-[2.5rem] border border-white bg-white/90 p-8 text-[#121417] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.05)] backdrop-blur-xl md:p-10">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent opacity-50" />

      <h3 className="[font-family:'Cormorant_Garamond',serif] text-3xl italic">Let's get your first car listed.</h3>
      <p className="mt-2 text-sm text-[#2C2F33]/60">
        It takes about 3 minutes to publish and start receiving requests.
      </p>

      <div className="mt-8 flex flex-col gap-4">
        <OnboardingRow
          icon={Target}
          title="Add car details"
          copy="Make, model, year, and VIN."
        />
        <OnboardingRow
          icon={ImageIcon}
          title="Upload photos"
          copy="High quality exterior and interior shots."
        />
        <OnboardingRow
          icon={SlidersVertical}
          title="Set rules"
          copy="Define km/day limit, travel zone, and driver mode."
        />
      </div>

      <Link
        to="/renter/listings/new"
        className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D85C2F] px-4 py-4 text-sm font-bold text-[#F4EFE8] shadow-xl shadow-[#D85C2F]/20 transition-colors duration-300 hover:bg-[#121417]"
      >
        <PlusCircle className="size-4" />
        Create Your First Listing
      </Link>

      <a
        href="#how-hosting-works"
        className="mt-4 inline-flex w-full items-center justify-center text-center text-[11px] font-bold uppercase tracking-widest text-[#121417] transition-colors hover:text-[#D85C2F]"
      >
        See how owner approval works
      </a>
    </div>
  );
}

function OnboardingRow({
  icon: Icon,
  title,
  copy,
}: {
  icon: LucideIcon;
  title: string;
  copy: string;
}) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-[#2C2F33]/5 bg-[#F4EFE8]/60 p-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D85C2F]/10 text-[#D85C2F]">
        <Icon className="size-5" />
      </div>
      <div>
        <h4 className="text-sm font-bold text-[#121417]">{title}</h4>
        <p className="text-[11px] text-[#2C2F33]/56">{copy}</p>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-[#2C2F33]/10 bg-white px-3 py-3">
      <p className="text-[11px] uppercase tracking-[0.12em] text-[#2C2F33]/62">{label}</p>
      <p className="text-lg font-semibold text-[#121417]">{value}</p>
    </div>
  );
}

function TrustCard({ icon: Icon, title, copy }: { icon: LucideIcon; title: string; copy: string }) {
  return (
    <article className="rounded-[2rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)]">
      <div className="inline-flex rounded-2xl bg-[#D85C2F]/12 p-3 text-[#D85C2F]"><Icon className="size-5" /></div>
      <h3 className="mt-5 text-xl font-semibold">{title}</h3>
      <p className="mt-3 text-sm text-[#2C2F33]/74">{copy}</p>
    </article>
  );
}

function ActionPill({ title, count, helper }: { title: string; count: number; helper: string }) {
  return (
    <article className="pill-item min-w-[78vw] rounded-[1.9rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-5 shadow-[0_14px_36px_rgba(18,20,23,0.08)] sm:min-w-[54vw] md:min-w-0">
      <p className="text-xs uppercase tracking-[0.13em] text-[#2C2F33]/64">{title}</p>
      <div className="mt-2 flex items-end justify-between gap-2">
        <span className="text-3xl font-semibold leading-none text-[#121417]">{count}</span>
        <span className="text-xs text-[#2C2F33]/62">live</span>
      </div>
      <p className="mt-3 text-xs text-[#2C2F33]/68">{helper}</p>
    </article>
  );
}

function DataPill({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#2C2F33]/10 bg-white px-3 py-3">
      <p className="mb-1 inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.11em] text-[#2C2F33]/60">
        <Icon className="size-3.5 text-[#D85C2F]" />
        {label}
      </p>
      <p className="text-sm text-[#121417]">{value}</p>
    </div>
  );
}

function FitCheckPill({ ok, okLabel, warnLabel }: { ok: boolean; okLabel: string; warnLabel: string }) {
  return (
    <span
      className={`rounded-full border px-3 py-1 ${
        ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'
      }`}
    >
      <span className="inline-flex items-center gap-1">
        {ok ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
        <span>{ok ? `OK: ${okLabel}` : `Attention: ${warnLabel}`}</span>
      </span>
    </span>
  );
}

function RequestSkeleton() {
  return (
    <div className="animate-pulse rounded-[2rem] border border-[#2C2F33]/10 bg-[#FFF7EF] p-6">
      <div className="h-6 w-52 rounded bg-[#2C2F33]/12" />
      <div className="mt-3 h-4 w-44 rounded bg-[#2C2F33]/10" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-16 rounded-2xl bg-[#2C2F33]/10" />
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <div className="h-7 w-32 rounded-full bg-[#2C2F33]/10" />
        <div className="h-7 w-36 rounded-full bg-[#2C2F33]/10" />
        <div className="h-7 w-32 rounded-full bg-[#2C2F33]/10" />
      </div>
    </div>
  );
}

function MessageSkeleton() {
  return (
    <div className="animate-pulse rounded-[2rem] border border-[#2C2F33]/10 bg-[#FFF7EF] p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="h-3 w-20 rounded bg-[#2C2F33]/10" />
          <div className="h-5 w-40 rounded bg-[#2C2F33]/12" />
          <div className="h-4 w-32 rounded bg-[#2C2F33]/10" />
        </div>
        <div className="h-6 w-16 rounded-full bg-[#2C2F33]/10" />
      </div>
      <div className="mt-4 h-4 w-full rounded bg-[#2C2F33]/10" />
      <div className="mt-2 h-4 w-5/6 rounded bg-[#2C2F33]/10" />
      <div className="mt-5 flex items-center justify-between">
        <div className="h-7 w-40 rounded-full bg-[#2C2F33]/10" />
        <div className="h-8 w-28 rounded-full bg-[#2C2F33]/10" />
      </div>
    </div>
  );
}

function ListingSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-[2rem] border border-[#2C2F33]/10 bg-white">
      <div className="h-52 bg-[#2C2F33]/12" />
      <div className="space-y-3 px-5 py-5">
        <div className="h-6 w-2/3 rounded bg-[#2C2F33]/12" />
        <div className="h-4 w-1/2 rounded bg-[#2C2F33]/10" />
        <div className="h-8 rounded-full bg-[#2C2F33]/10" />
        <div className="grid grid-cols-3 gap-2">
          <div className="h-8 rounded-full bg-[#2C2F33]/10" />
          <div className="h-8 rounded-full bg-[#2C2F33]/10" />
          <div className="h-8 rounded-full bg-[#2C2F33]/10" />
        </div>
      </div>
    </div>
  );
}

function SupportPill({ icon: Icon, title, copy }: { icon: LucideIcon; title: string; copy: string }) {
  return (
    <article className="rounded-2xl border border-white/12 bg-white/6 p-4">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-[#D85C2F]/20 p-2 text-[#D85C2F]"><Icon className="size-4" /></div>
        <div>
          <p className="text-sm font-semibold text-[#F4EFE8]">{title}</p>
          <p className="mt-1 text-xs text-[#F4EFE8]/72">{copy}</p>
        </div>
      </div>
    </article>
  );
}

function MobileChip({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide">{children}</a>;
}

function MobileRoute({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide">{children}</Link>;
}

type Tone = 'accent' | 'sand' | 'switch';

function toneClass(tone: Tone): string {
  if (tone === 'sand') {
    return 'border border-[#2C2F33]/18 bg-[#F4EFE8] text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-[#F4EFE8]';
  }
  if (tone === 'switch') {
    return 'border border-[#D85C2F]/56 bg-[#D85C2F]/94 text-[#FFF7EF] shadow-[0_0_26px_rgba(216,92,47,0.4)] hover:border-[#121417] hover:bg-[#121417] hover:text-[#FFF7EF]';
  }
  return 'border border-[#D85C2F] bg-[#D85C2F] text-[#FFF7EF] hover:border-[#121417] hover:bg-[#121417] hover:text-[#FFF7EF]';
}

function MagneticLink({ to, tone, children, className = '' }: { to: string; tone: Tone; children: ReactNode; className?: string }) {
  const style = toneClass(tone);
  return (
    <Link
      to={to}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold tracking-wide transition-colors duration-200 ${style} ${className}`}
    >
      {children}
    </Link>
  );
}

function MagneticAnchor({ href, tone, children, className = '' }: { href: string; tone: Tone; children: ReactNode; className?: string }) {
  const style = toneClass(tone);
  return (
    <a
      href={href}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold tracking-wide transition-colors duration-200 ${style} ${className}`}
    >
      {children}
    </a>
  );
}

function MagneticButton({ onClick, tone, children, className = '' }: { onClick: () => void; tone: Tone; children: ReactNode; className?: string }) {
  const style = toneClass(tone);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold tracking-wide transition-colors duration-200 ${style} ${className}`}
    >
      {children}
    </button>
  );
}
