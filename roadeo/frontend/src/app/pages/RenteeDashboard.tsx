import { Link, useNavigate } from 'react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  CalendarRange,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  KeyRound,
  LifeBuoy,
  LogOut,
  MapPin,
  Search,
  Send,
  ShieldCheck,
  Star,
  UserCircle2,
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
import { Calendar } from '../components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { useAuth } from '../context/authShared';
import { fetchRenteeBookings, readLegacyStoredRenteeBookings } from '../services/bookingService';
import {
  fetchConversations,
  type MessagingParticipantContext,
} from '../services/messagingService';
import { getCars, initializeMockData } from '../utils/mockData';
import type { Car as CarType } from '../types';

gsap.registerPlugin(ScrollTrigger);

type DriverMode = 'with' | 'without';

type FeaturedCar = {
  id: string;
  title: string;
  imageUrl: string;
  location: string;
  pricePerDay: number;
  rating: number;
  badges: string[];
};

type HowStep = {
  id: string;
  step: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

const FALLBACK_CARS: FeaturedCar[] = [
  {
    id: 'fallback_1',
    title: 'Toyota Camry 2022',
    imageUrl:
      'https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=1200&q=80',
    location: 'Downtown, San Francisco',
    pricePerDay: 45,
    rating: 4.8,
    badges: ['200 km/day included', 'Within province', 'Driver available'],
  },
  {
    id: 'fallback_2',
    title: 'Honda CR-V 2023',
    imageUrl:
      'https://images.unsplash.com/photo-1645099383164-319a0925f8bc?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    location: 'Marina District, San Francisco',
    pricePerDay: 65,
    rating: 4.7,
    badges: ['200 km/day included', 'City + province', 'Self-drive ready'],
  },
  {
    id: 'fallback_3',
    title: 'Tesla Model 3 2024',
    imageUrl:
      'https://images.unsplash.com/photo-1560958089-b8a1929cea89?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    location: 'SoMa, San Francisco',
    pricePerDay: 85,
    rating: 4.9,
    badges: ['220 km/day included', 'Within province', 'Driver available'],
  },
];

const HOW_STEPS: HowStep[] = [
  {
    id: 'search',
    step: 'Step 01',
    title: 'Search',
    description: 'Set your pickup spot, dates, and trip style to browse nearby cars.',
    icon: Search,
  },
  {
    id: 'request',
    step: 'Step 02',
    title: 'Request',
    description: 'Send a booking request with your trip details and expected timing.',
    icon: Send,
  },
  {
    id: 'approval',
    step: 'Step 03',
    title: 'Owner Approval',
    description: 'Owners review your request and confirm once everything looks right.',
    icon: CheckCircle2,
  },
  {
    id: 'pickup',
    step: 'Step 04',
    title: 'Pick up & Drive',
    description: 'Meet up, do a quick handoff, and start your trip with clear rules.',
    icon: KeyRound,
  },
];
const BOOKING_AUTH_TOKEN_STORAGE_KEYS = ['roadeo_auth_token', 'roadeo_token'] as const;

function hashFromId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) % 100000;
  }
  return Math.abs(hash);
}

function ratingFromId(id: string): number {
  const hash = hashFromId(id);
  return Number((4.6 + (hash % 4) * 0.1).toFixed(1));
}

function badgesFromCar(car: CarType): string[] {
  const hash = hashFromId(car.id);
  const kmCap = 180 + (hash % 5) * 20;
  const zone = hash % 3 === 0 ? 'City only' : 'Within province';
  const driver = hash % 2 === 0 ? 'Driver available' : 'Self-drive ready';
  return [`${kmCap} km/day included`, zone, driver];
}

function toFeaturedCar(car: CarType): FeaturedCar {
  return {
    id: car.id,
    title: `${car.make} ${car.model} ${car.year}`,
    imageUrl: car.imageUrl,
    location: car.location || car.city,
    pricePerDay: car.pricePerDay,
    rating: ratingFromId(car.id),
    badges: badgesFromCar(car),
  };
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(base.getDate() + days);
  return next;
}

function toInputDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function startOfLocalDay(value: Date): Date {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
}

function toDateFromInput(value: string): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function formatDateForDisplay(value: string): string {
  const parsed = toDateFromInput(value);
  if (!parsed) return 'Select date';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
}

function greetingForTime(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatTripWindow(startDate: string, endDate: string): string {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 'Approved ride is ready';
  }
  const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  return `${fmt.format(start)} - ${fmt.format(end)}`;
}

function getFeaturedCarsSnapshot(): FeaturedCar[] {
  const availableCars = getCars().filter((car) => car.available);
  return availableCars.length ? availableCars.map(toFeaturedCar) : FALLBACK_CARS;
}

function getTripStatusSnapshot(userId?: string): {
  pendingCount: number;
  approvedCount: number;
  nextRideCopy: string;
} {
  if (!userId) {
    return {
      pendingCount: 0,
      approvedCount: 0,
      nextRideCopy: 'No approved ride yet',
    };
  }

  const userBookings = readLegacyStoredRenteeBookings(userId);
  return buildTripStatusSnapshot(userBookings);
}

function buildTripStatusSnapshot(bookings: Array<{ status: string; startDate: string; endDate: string }>): {
  pendingCount: number;
  approvedCount: number;
  nextRideCopy: string;
} {
  const pendingCount = bookings.filter((booking) => booking.status === 'pending').length;
  const approvedBookings = bookings
    .filter((booking) => booking.status === 'approved')
    .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());

  return {
    pendingCount,
    approvedCount: approvedBookings.length,
    nextRideCopy: approvedBookings.length
      ? `Next pickup ${formatTripWindow(approvedBookings[0].startDate, approvedBookings[0].endDate)}`
      : 'No approved ride yet',
  };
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

export function RenteeDashboard() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const userId = user?.id;
  const userName = user?.name ?? '';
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
  const [searchCity, setSearchCity] = useState('Calgary');
  const [fromDate, setFromDate] = useState(() => toInputDate(new Date()));
  const [toDate, setToDate] = useState(() => toInputDate(addDays(new Date(), 2)));
  const [driverMode, setDriverMode] = useState<DriverMode>('without');
  const [isFromPickerOpen, setIsFromPickerOpen] = useState(false);
  const [isToPickerOpen, setIsToPickerOpen] = useState(false);

  const [featuredCars, setFeaturedCars] = useState<FeaturedCar[]>(() => getFeaturedCarsSnapshot());
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const featuredCarouselRef = useRef<HTMLDivElement | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const [pendingCount, setPendingCount] = useState(() => getTripStatusSnapshot(userId).pendingCount);
  const [approvedCount, setApprovedCount] = useState(() => getTripStatusSnapshot(userId).approvedCount);
  const [nextRideCopy, setNextRideCopy] = useState(() => getTripStatusSnapshot(userId).nextRideCopy);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    initializeMockData();
    const featuredSnapshot = getFeaturedCarsSnapshot();
    let cancelled = false;
    const resetTimer = window.setTimeout(() => setFeaturedLoading(true), 0);
    const loadingTimer = window.setTimeout(() => {
      void (async () => {
        const fallbackTripStatusSnapshot = getTripStatusSnapshot(userId);

        let tripStatusSnapshot = fallbackTripStatusSnapshot;

        try {
          const backendBookings = await fetchRenteeBookings();
          tripStatusSnapshot = buildTripStatusSnapshot(backendBookings);
        } catch {
          // Ticket 9 auth migration is not complete yet, so keep a local fallback
          // until rentee auth/session is fully backend-backed.
          tripStatusSnapshot = fallbackTripStatusSnapshot;
        }

        if (cancelled) return;

        setFeaturedCars(featuredSnapshot);
        setPendingCount(tripStatusSnapshot.pendingCount);
        setApprovedCount(tripStatusSnapshot.approvedCount);
        setNextRideCopy(tripStatusSnapshot.nextRideCopy);
        setFeaturedLoading(false);
      })();
    }, 420);

    return () => {
      cancelled = true;
      window.clearTimeout(resetTimer);
      window.clearTimeout(loadingTimer);
    };
  }, [userId]);

  useEffect(() => {
    if (!participantContext) {
      Promise.resolve().then(() => setUnreadCount(0));
      return;
    }

    if (!readBookingAuthToken()) {
      Promise.resolve().then(() => setUnreadCount(0));
      return;
    }

    let cancelled = false;
    const updateUnread = async () => {
      try {
        const conversations = await fetchConversations({ participantContext });
        if (cancelled) return;

        setUnreadCount(
          conversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0)
        );
      } catch {
        // Keep the last successful unread count if background refresh fails.
      }
    };

    const initialTimer = window.setTimeout(() => {
      void updateUnread();
    }, 0);
    const intervalId = window.setInterval(() => {
      void updateUnread();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [participantContext]);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ctx = gsap.context(() => {
      if (reduceMotion) return;

      gsap.from('.trip-hero-item', {
        y: 38,
        opacity: 0,
        duration: 1,
        stagger: 0.12,
        ease: 'power3.out',
      });

      gsap.from('.trip-search-item', {
        x: 30,
        opacity: 0,
        duration: 1,
        stagger: 0.1,
        ease: 'power3.out',
      });

      gsap.from('.status-chip', {
        y: 24,
        opacity: 0,
        duration: 0.8,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });

      gsap.from('.featured-card', {
        y: 22,
        duration: 0.7,
        ease: 'power3.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: '#available-nearby',
          start: 'top 72%',
        },
      });

      gsap.from('.how-step', {
        y: 28,
        opacity: 0,
        duration: 0.75,
        stagger: 0.11,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '#how-it-works',
          start: 'top 74%',
        },
      });

      gsap.from('.trust-item', {
        y: 16,
        opacity: 0,
        duration: 0.6,
        stagger: 0.1,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: '#safety-strip',
          start: 'top 82%',
        },
      });
    }, pageRef);

    const refreshId = window.setTimeout(() => ScrollTrigger.refresh(), 240);
    return () => {
      window.clearTimeout(refreshId);
      ctx.revert();
    };
  }, [featuredCars.length, featuredLoading]);

  useEffect(() => {
    const node = featuredCarouselRef.current;
    if (!node) return;

    const updateControls = () => {
      const maxScrollLeft = node.scrollWidth - node.clientWidth - 1;
      setCanScrollPrev(node.scrollLeft > 1);
      setCanScrollNext(node.scrollLeft < maxScrollLeft);
    };

    updateControls();
    node.addEventListener('scroll', updateControls, { passive: true });
    window.addEventListener('resize', updateControls);

    return () => {
      node.removeEventListener('scroll', updateControls);
      window.removeEventListener('resize', updateControls);
    };
  }, [featuredLoading, featuredCars.length]);

  const greeting = useMemo(() => greetingForTime(new Date()), []);
  const displayName = userName ? userName.split(' ')[0] : 'Traveler';
  const initials = userName
    ? userName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('')
    : 'RT';

  const todayDate = useMemo(() => startOfLocalDay(new Date()), []);
  const fromDateValue = useMemo(() => toDateFromInput(fromDate), [fromDate]);
  const toDateValue = useMemo(() => toDateFromInput(toDate), [toDate]);

  const handleFromDateSelect = (value: Date | undefined) => {
    if (!value) return;
    const normalized = startOfLocalDay(value);
    const nextFrom = toInputDate(normalized);
    setFromDate(nextFrom);

    if (toDateValue && startOfLocalDay(toDateValue) < normalized) {
      setToDate(nextFrom);
    }

    setIsFromPickerOpen(false);
  };

  const handleToDateSelect = (value: Date | undefined) => {
    if (!value) return;
    const normalized = startOfLocalDay(value);
    const nextTo = toInputDate(normalized);
    setToDate(nextTo);
    setIsToPickerOpen(false);
  };

  const handleSearch = () => {
    const params = new URLSearchParams();
    if (searchCity.trim()) params.set('city', searchCity.trim());
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    params.set('driver', driverMode);
    navigate(`/rentee/trip-details?${params.toString()}`);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const scrollFeaturedCars = (direction: 'prev' | 'next') => {
    const node = featuredCarouselRef.current;
    if (!node) return;
    const amount = Math.max(node.clientWidth * 0.82, 320);
    node.scrollBy({
      left: direction === 'next' ? amount : -amount,
      behavior: 'smooth',
    });
  };

  return (
    <div
      ref={pageRef}
      className="relative overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div
        className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply"
        style={{ backgroundImage: NOISE_TEXTURE }}
      />

      <div className="relative z-20">
        <nav
          className="pointer-events-none fixed left-1/2 top-6 z-50 w-[90%] max-w-6xl -translate-x-1/2 transition-all duration-700"
          style={{ transitionTimingFunction: 'cubic-bezier(0.87, 0, 0.13, 1)' }}
        >
          <div
            className={`pointer-events-auto flex items-center justify-between rounded-full px-4 py-3 transition-all duration-700 sm:px-6 ${
              isScrolled
                ? 'border border-[#2C2F33]/12 bg-[#F4EFE8]/80 text-[#121417] shadow-[0_20px_50px_rgba(18,20,23,0.2)] backdrop-blur-xl'
                : 'border border-white/20 bg-white/5 text-[#F4EFE8]'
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

            <div className="hidden items-center gap-7 md:flex">
              <MagneticNavItem href="#top" active>
                Dashboard
              </MagneticNavItem>
              <MagneticNavItem href="#available-nearby">Browse</MagneticNavItem>
              <MagneticNavItem href="#how-it-works">How it Works</MagneticNavItem>
              {/* <MagneticNavItem href="#safety-strip">Safety</MagneticNavItem> */}
            </div>

            <div className="flex items-center gap-2">
              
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
                  {pendingCount > 0 && (
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/rentee/trips?tab=pending')}
                    >
                      {pendingCount} pending request{pendingCount > 1 ? 's' : ''} waiting for approval
                    </DropdownMenuItem>
                  )}
                  {approvedCount > 0 && (
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/rentee/trips?tab=upcoming')}
                    >
                      {approvedCount} approved upcoming trip{approvedCount > 1 ? 's' : ''}
                    </DropdownMenuItem>
                  )}
                  {unreadCount === 0 && pendingCount === 0 && approvedCount === 0 && (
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
                    onSelect={() => navigate('/')}
                  >
                    About
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer rounded-xl border border-[#D85C2F]/35 bg-[#D85C2F]/16 px-3 py-2 text-sm font-semibold text-[#D85C2F] focus:bg-[#D85C2F]/24 focus:text-[#A94624]"
                    onSelect={() => navigate('/renter/dashboard')}
                  >
                    Switch to Renter
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-2 bg-[#]/12" />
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

        <section id="top" className="relative overflow-hidden">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{
              backgroundImage:
                'url("https://images.unsplash.com/photo-1668393618167-88d5b79649b9?q=80&w=2400&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D")',
            }}
          />
          <div className="absolute inset-0 bg-[#121417]/74 mix-blend-multiply" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#121417] via-[#121417]/55 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#121417]/90 via-[#121417]/40 to-transparent 2xl:via-[#121417]/50" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_86%_12%,rgba(216,92,47,0.32),transparent_48%)]" />

          <div className="relative mx-auto flex min-h-[100dvh] w-[min(94%,1440px)] items-end pb-20 pt-32 sm:pb-24 2xl:w-[min(90%,1600px)]">
            <div className="grid w-full gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-end lg:gap-12 xl:gap-16 2xl:gap-20">
              <div>
                <p className="trip-hero-item mb-5 inline-flex rounded-full border border-white/24 bg-white/10 px-4 py-2 text-xs uppercase tracking-[0.15em] text-[#F4EFE8] backdrop-blur">
                  {greeting}, {displayName}
                </p>
                <h1 className="trip-hero-item text-4xl font-semibold leading-[0.95] text-[#F4EFE8] sm:text-5xl md:text-6xl 2xl:text-7xl">
                  Your next ride,
                </h1>
                <p className="trip-hero-item mt-1 text-6xl italic leading-[0.88] text-[#D85C2F] sm:text-7xl md:text-8xl 2xl:text-9xl [font-family:'Cormorant_Garamond',serif]">
                  crafted nearby.
                </p>
                <p className="trip-hero-item mt-6 max-w-2xl text-base text-[#F4EFE8]/82 sm:text-lg 2xl:text-xl">
                  Browse verified cars, send a request, and move when the owner approves.
                </p>

                <div className="trip-hero-item mt-8 grid items-stretch gap-3 sm:grid-cols-2 sm:auto-rows-fr">
                  <StatusChip
                    title="Pending Requests"
                    count={pendingCount}
                    helper="Waiting for owner approval"
                    to="/rentee/trips?tab=pending"
                  />
                  <StatusChip
                    title="Next Ride"
                    count={approvedCount}
                    helper={nextRideCopy}
                    to="/rentee/trips?tab=upcoming"
                    highlight
                  />
                </div>

                {/* <div className="trip-hero-item mt-8 grid max-w-xl grid-cols-2 gap-3 text-[#F4EFE8] sm:grid-cols-3">
                  <Metric label="Cars nearby" value={`${availableCount}+`} />
                  <Metric label="Avg price/day" value={`$${averagePrice}`} />
                  <Metric label="Owner reply" value="~15 min" />
                </div> */}
              </div>

              <div className="trip-search-item max-w-lg rounded-[2.2rem] border border-white/30 bg-[#FFF7EF]/88 p-6 text-[#121417] shadow-[0_24px_70px_rgba(18,20,23,0.25)] backdrop-blur-xl sm:p-8 lg:ml-auto">
                <p className="trip-search-item mb-2 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/72">
                  Search cars
                </p>
                <h2 className="trip-search-item mb-6 text-2xl font-semibold leading-tight">
                  Build your next trip in a minute
                </h2>

                <div className="trip-search-item space-y-4">
                  <label className="block">
                    <span className="mb-2 inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/72">
                      <MapPin className="size-3.5 text-[#D85C2F]" />
                      Pickup location
                    </span>
                    <input
                      value={searchCity}
                      onChange={(event) => setSearchCity(event.target.value)}
                      className="w-full rounded-xl border border-[#2C2F33]/14 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#D85C2F]/50"
                      placeholder="City or neighborhood"
                    />
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-2 inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/72">
                        <CalendarRange className="size-3.5 text-[#D85C2F]" />
                        From
                      </span>
                      <Popover open={isFromPickerOpen} onOpenChange={setIsFromPickerOpen}>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="flex w-full items-center justify-between rounded-xl border border-[#2C2F33]/14 bg-white px-4 py-3 text-left text-sm text-[#121417] outline-none transition hover:border-[#D85C2F]/35 focus-visible:border-[#D85C2F]/50"
                          >
                            <span>{formatDateForDisplay(fromDate)}</span>
                            <ChevronDown className="size-4 text-[#2C2F33]/56" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="start"
                          sideOffset={8}
                          className="w-auto overflow-hidden rounded-2xl border-[#2C2F33]/14 bg-[#FFF7EF] p-0 shadow-[0_16px_40px_rgba(18,20,23,0.16)]"
                        >
                          <Calendar
                            mode="single"
                            selected={fromDateValue}
                            onSelect={handleFromDateSelect}
                            disabled={(date) => startOfLocalDay(date) < todayDate}
                            className="p-3"
                            classNames={{
                              day_selected:
                                'bg-[#D85C2F] text-white hover:bg-[#D85C2F] hover:text-white focus:bg-[#D85C2F] focus:text-white',
                              day_today: 'bg-[#121417]/10 text-[#121417]',
                            }}
                          />
                        </PopoverContent>
                      </Popover>
                    </label>
                    <label className="block">
                      <span className="mb-2 inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/72">
                        <CalendarRange className="size-3.5 text-[#D85C2F]" />
                        To
                      </span>
                      <Popover open={isToPickerOpen} onOpenChange={setIsToPickerOpen}>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="flex w-full items-center justify-between rounded-xl border border-[#2C2F33]/14 bg-white px-4 py-3 text-left text-sm text-[#121417] outline-none transition hover:border-[#D85C2F]/35 focus-visible:border-[#D85C2F]/50"
                          >
                            <span>{formatDateForDisplay(toDate)}</span>
                            <ChevronDown className="size-4 text-[#2C2F33]/56" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="start"
                          sideOffset={8}
                          className="w-auto overflow-hidden rounded-2xl border-[#2C2F33]/14 bg-[#FFF7EF] p-0 shadow-[0_16px_40px_rgba(18,20,23,0.16)]"
                        >
                          <Calendar
                            mode="single"
                            selected={toDateValue}
                            onSelect={handleToDateSelect}
                            disabled={(date) => {
                              const day = startOfLocalDay(date);
                              if (day < todayDate) return true;
                              if (fromDateValue && day < startOfLocalDay(fromDateValue)) return true;
                              return false;
                            }}
                            className="p-3"
                            classNames={{
                              day_selected:
                                'bg-[#D85C2F] text-white hover:bg-[#D85C2F] hover:text-white focus:bg-[#D85C2F] focus:text-white',
                              day_today: 'bg-[#121417]/10 text-[#121417]',
                            }}
                          />
                        </PopoverContent>
                      </Popover>
                    </label>
                  </div>

                  <div>
                    <p className="mb-2 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/72">
                      Trip option
                    </p>
                    <div className="grid grid-cols-2 rounded-full border border-[#2C2F33]/14 bg-[#F4EFE8] p-1">
                      <button
                        type="button"
                        onClick={() => setDriverMode('without')}
                        className={`rounded-full px-4 py-2 text-sm transition ${
                          driverMode === 'without'
                            ? 'bg-[#121417] text-[#F4EFE8] shadow'
                            : 'text-[#2C2F33]/74 hover:bg-white'
                        }`}
                      >
                        Without driver
                      </button>
                      <button
                        type="button"
                        onClick={() => setDriverMode('with')}
                        className={`rounded-full px-4 py-2 text-sm transition ${
                          driverMode === 'with'
                            ? 'bg-[#121417] text-[#F4EFE8] shadow'
                            : 'text-[#2C2F33]/74 hover:bg-white'
                        }`}
                      >
                        With driver
                      </button>
                    </div>
                  </div>

                  <MagneticSearchButton onClick={handleSearch}>Search Cars</MagneticSearchButton>
                  <p className="[font-family:'Space_Mono',monospace] text-[10px] uppercase tracking-[0.12em] text-[#2C2F33]/56">
                    Clear rules and pickup details appear before you request.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="available-nearby" className="px-4 py-24 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)] 2xl:w-[min(100%,1440px)]">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="mb-3 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/72">
                  Available near you
                </p>
                <h2 className="max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">
                  Handpicked cars ready for pickup
                </h2>
              </div>
              <Link
                to="/rentee/search"
                className="inline-flex w-fit items-center gap-2 self-start rounded-full border border-[#D85C2F] bg-[#D85C2F] px-6 py-2.5 text-sm font-semibold tracking-wide text-[#F4EFE8] transition-colors duration-300 hover:border-[#121417] hover:bg-[#121417] md:self-auto"
              >
                Browse All
                <span className="text-base">-&gt;</span>
              </Link>
            </div>

            <div className="mt-10 space-y-4">
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => scrollFeaturedCars('prev')}
                  disabled={featuredLoading || !canScrollPrev}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#2C2F33]/16 bg-white text-[#121417] shadow-[0_10px_25px_rgba(18,20,23,0.08)] transition hover:border-[#D85C2F]/40 hover:text-[#D85C2F] disabled:cursor-not-allowed disabled:opacity-35"
                  aria-label="Scroll cars left"
                >
                  <ChevronLeft className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollFeaturedCars('next')}
                  disabled={featuredLoading || !canScrollNext}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#2C2F33]/16 bg-white text-[#121417] shadow-[0_10px_25px_rgba(18,20,23,0.08)] transition hover:border-[#D85C2F]/40 hover:text-[#D85C2F] disabled:cursor-not-allowed disabled:opacity-35"
                  aria-label="Scroll cars right"
                >
                  <ChevronRight className="size-5" />
                </button>
              </div>

              <div className="relative">
                <div className="overflow-hidden rounded-[2.2rem] border border-[#2C2F33]/10 bg-[#FFF7EF]/55 p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_12px_30px_rgba(18,20,23,0.06)]">
                  <div
                    ref={featuredCarouselRef}
                    className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-2 pb-4 pt-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden md:px-3"
                  >
                    {featuredLoading
                      ? Array.from({ length: 4 }).map((_, index) => <FeaturedSkeleton key={index} />)
                      : featuredCars.map((car) => <FeaturedCarCard key={car.id} car={car} />)}
                  </div>
                </div>
                <div className="pointer-events-none absolute inset-x-0 top-0 h-7 rounded-t-[2.2rem] bg-gradient-to-b from-[#F4EFE8] via-[#F4EFE8]/72 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 rounded-b-[2.2rem] bg-gradient-to-t from-[#F4EFE8] via-[#F4EFE8]/72 to-transparent" />
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="px-4 pb-24 pt-8 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)] 2xl:w-[min(100%,1440px)]">
            <p className="mb-3 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/72">How it works</p>
            <h2 className="max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">
              From search to pickup in a calm, simple flow
            </h2>

            <div className="-mx-4 mt-10 flex gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
              {HOW_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <article
                    key={step.id}
                    className="how-step min-w-[78vw] rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)] sm:min-w-[58vw] lg:min-w-0"
                  >
                    <p className="text-xs uppercase tracking-[0.14em] text-[#2C2F33]/58">
                      {step.step}
                    </p>
                    <div className="mt-4 inline-flex rounded-2xl bg-[#D85C2F]/12 p-3 text-[#D85C2F]">
                      <Icon className="size-5" />
                    </div>
                    <h3 className="mt-5 text-xl font-semibold">{step.title}</h3>
                    <p className="mt-3 text-sm text-[#2C2F33]/74">{step.description}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="safety-strip" className="px-4 pb-24 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)] 2xl:w-[min(100%,1440px)] rounded-[2.4rem] bg-[#121417] px-6 py-8 text-[#F4EFE8] shadow-[0_24px_64px_rgba(18,20,23,0.3)] sm:px-8 sm:py-10">
            <p className="text-xs uppercase tracking-[0.14em] text-[#F4EFE8]/66">Trust</p>
            <p className="mt-3 max-w-3xl text-2xl leading-tight sm:text-3xl">
              Verified owners. Clear rules. Support when you need it.
            </p>

            <div className="mt-7 grid gap-3 md:grid-cols-3">
              <TrustPill
                icon={ShieldCheck}
                title="Verified hosts"
                copy="Identity checks before listings go live."
              />
              <TrustPill
                icon={CheckCircle2}
                title="Transparent trip rules"
                copy="Mileage limits and zones are shown before request."
              />
              <TrustPill
                icon={LifeBuoy}
                title="Support online"
                copy="Help is available before pickup and during your trip."
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function StatusChip({
  title,
  count,
  helper,
  to,
  highlight = false,
}: {
  title: string;
  count: number;
  helper: string;
  to: string;
  highlight?: boolean;
}) {
  const sharedClass =
    'status-chip group flex h-full flex-col justify-start rounded-[1.4rem] border px-4 py-4 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_30px_rgba(18,20,23,0.18)] active:scale-[0.99]';

  if (to.startsWith('/')) {
    return (
      <Link
        to={to}
        className={`${sharedClass} ${
          highlight
            ? 'border-[#D85C2F]/45 bg-[#D85C2F]/16 text-[#F4EFE8] shadow-[0_10px_24px_rgba(216,92,47,0.28)]'
            : 'border-white/24 bg-white/12 text-[#F4EFE8]'
        }`}
      >
        <p className="text-xs uppercase tracking-[0.13em] text-current/72">{title}</p>
        <div className="mt-2 flex items-end justify-between gap-2">
          <span className="text-2xl font-semibold">{count}</span>
          <span className="text-xs text-current/72">open</span>
        </div>
        <p className="mt-auto min-h-[2.25rem] pt-2 text-xs text-current/78">{helper}</p>
      </Link>
    );
  }

  return (
    <a
      href={to}
      className={`${sharedClass} ${
        highlight
          ? 'border-[#D85C2F]/45 bg-[#D85C2F]/16 text-[#F4EFE8] shadow-[0_10px_24px_rgba(216,92,47,0.28)]'
          : 'border-white/24 bg-white/12 text-[#F4EFE8]'
      }`}
    >
      <p className="text-xs uppercase tracking-[0.13em] text-current/72">{title}</p>
      <div className="mt-2 flex items-end justify-between gap-2">
        <span className="text-2xl font-semibold">{count}</span>
        <span className="text-xs text-current/72">open</span>
      </div>
      <p className="mt-auto min-h-[2.25rem] pt-2 text-xs text-current/78">{helper}</p>
    </a>
  );
}

function FeaturedCarCard({ car }: { car: FeaturedCar }) {
  return (
    <Link
      to={`/rentee/car/${car.id}`}
      className="featured-card group snap-start min-w-[80vw] overflow-hidden rounded-[2rem] border border-[#2C2F33]/12 bg-white shadow-[0_16px_42px_rgba(18,20,23,0.1)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_52px_rgba(18,20,23,0.16)] active:scale-[0.99] sm:min-w-[58vw] lg:min-w-[24rem]"
    >
      <div className="relative h-56 overflow-hidden">
        <img
          src={car.imageUrl}
          alt={car.title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#121417]/60 via-[#121417]/10 to-transparent" />
        <div className="absolute bottom-4 left-4 rounded-full bg-[#121417]/78 px-3 py-1 text-xs font-medium text-[#F4EFE8] backdrop-blur">
          ${car.pricePerDay}/day
        </div>
      </div>

      <div className="space-y-3 px-5 py-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold leading-tight">{car.title}</h3>
          <div className="inline-flex items-center gap-1 rounded-full border border-[#2C2F33]/12 bg-[#F4EFE8] px-2 py-1 text-xs">
            <Star className="size-3 fill-[#D85C2F] text-[#D85C2F]" />
            <span>{car.rating.toFixed(1)}</span>
          </div>
        </div>

        <p className="inline-flex items-center gap-2 text-sm text-[#2C2F33]/72">
          <MapPin className="size-4 text-[#D85C2F]" />
          {car.location}
        </p>

        <div className="flex flex-wrap gap-2">
          {car.badges.map((badge) => (
            <span
              key={badge}
              className="rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1 text-xs text-[#2C2F33]/80"
            >
              {badge}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}

function FeaturedSkeleton() {
  return (
    <div className="min-w-[80vw] snap-start animate-pulse overflow-hidden rounded-[2rem] border border-[#2C2F33]/10 bg-white sm:min-w-[58vw] lg:min-w-[24rem]">
      <div className="h-56 bg-[#2C2F33]/10" />
      <div className="space-y-3 px-5 py-5">
        <div className="h-5 w-3/4 rounded bg-[#2C2F33]/12" />
        <div className="h-4 w-1/2 rounded bg-[#2C2F33]/10" />
        <div className="flex gap-2">
          <div className="h-6 w-28 rounded-full bg-[#2C2F33]/10" />
          <div className="h-6 w-24 rounded-full bg-[#2C2F33]/10" />
        </div>
      </div>
    </div>
  );
}

function TrustPill({
  icon: Icon,
  title,
  copy,
}: {
  icon: LucideIcon;
  title: string;
  copy: string;
}) {
  return (
    <div className="trust-item rounded-2xl border border-white/12 bg-white/6 p-4">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-[#D85C2F]/18 p-2 text-[#D85C2F]">
          <Icon className="size-4" />
        </div>
        <div>
          <p className="text-sm font-semibold text-[#F4EFE8]">{title}</p>
          <p className="mt-1 text-xs text-[#F4EFE8]/68">{copy}</p>
        </div>
      </div>
    </div>
  );
}

function MagneticNavItem({
  href,
  children,
  active = false,
}: {
  href: string;
  children: ReactNode;
  active?: boolean;
}) {
  const ref = useRef<HTMLAnchorElement | null>(null);

  const onMove = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    gsap.to(node, { x: x * 0.12, y: y * 0.12, duration: 0.3, ease: 'power3.out' });
  };

  const onLeave = () => {
    if (!ref.current) return;
    gsap.to(ref.current, { x: 0, y: 0, duration: 0.4, ease: 'power2.out' });
  };

  return (
    <a
      ref={ref}
      href={href}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={`relative text-sm font-medium tracking-wide transition-colors hover:text-[#D85C2F] after:absolute after:-bottom-1 after:left-0 after:h-[2px] after:rounded-full after:bg-[#D85C2F] after:shadow-[0_0_14px_rgba(216,92,47,0.6)] after:transition-all after:duration-300 ${
        active
          ? 'after:w-full after:opacity-100'
          : 'after:w-0 after:opacity-0 hover:after:w-full hover:after:opacity-100'
      }`}
    >
      {children}
    </a>
  );
}

function MagneticSearchButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-6 py-3.5 text-sm font-semibold tracking-wide text-white transition-colors duration-300 hover:border-[#121417] hover:bg-[#121417]"
    >
      <Search className="size-4" />
      {children}
    </button>
  );
}
