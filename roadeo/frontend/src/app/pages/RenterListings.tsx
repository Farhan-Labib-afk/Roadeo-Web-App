import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  ArchiveRestore,
  Bell,
  Car,
  ChevronDown,
  CircleCheck,
  CircleDot,
  Compass,
  Filter,
  LifeBuoy,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import { gsap } from 'gsap';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '../components/ui/alert-dialog';
import { useAuth } from '../context/authShared';
import type { Booking, Car as CarType, Conversation } from '../types';
import { toast } from 'sonner';
import { fetchOwnerBookings } from '../services/bookingService';
import {
  fetchConversations,
  type MessagingParticipantContext,
} from '../services/messagingService';
import {
  deleteOwnerListing,
  fetchArchivedOwnerListings,
  fetchOwnerListings,
  restoreOwnerListing,
  type ArchivedCar,
  ListingServiceError,
  updateOwnerListing,
} from '../services/listingService';
import { addDaysToDateOnly, compareDateOnly, formatDateOnly, todayDateOnly } from '../utils/dateOnly';

type ListingStatus = 'Published' | 'Paused' | 'Draft' | 'In Review' | 'Hidden' | 'Archived';
type FilterStatus = 'all' | 'published' | 'paused' | 'draft' | 'review' | 'hidden' | 'archived';
type SortMode = 'latest' | 'price_high' | 'price_low';
type TravelZone = 'City' | 'Province' | 'Cross-province';

type ListingView = {
  car: CarType;
  status: ListingStatus;
  imageUrl: string;
  includedKmPerDay: number;
  allowedZone: TravelZone;
  supportsDriver: boolean;
  nextAvailability: string;
  deletedAt?: string;
  archiveExpiresAt?: string;
  archiveDaysRemaining?: number;
};

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

const FALLBACK_IMAGES = [
  'https://images.unsplash.com/photo-1493238792000-8113da705763?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1542282088-fe8426682b8f?auto=format&fit=crop&w=1200&q=80',
];

const ZONES: TravelZone[] = ['City', 'Province', 'Cross-province'];

function hash(value: string): number {
  let out = 0;
  for (let i = 0; i < value.length; i += 1) out = (out * 31 + value.charCodeAt(i)) % 100000;
  return Math.abs(out);
}

function parseDate(value: string): Date | undefined {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function shortDate(value: string): string {
  const date = parseDate(value);
  if (!date) return 'Date pending';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
}

function shortDateOnly(value: string): string {
  return formatDateOnly(value);
}

function initialsFromName(name?: string): string {
  if (!name) return 'OS';
  const parts = name.split(' ').filter(Boolean).slice(0, 2);
  return parts.map((part) => part[0].toUpperCase()).join('') || 'OS';
}

function listingStatus(car: CarType): ListingStatus {
  if (!car.description.trim() || !car.imageUrl.trim()) return 'Draft';
  if (car.adminStatus === 'review') return 'In Review';
  if (car.adminStatus === 'hidden') return 'Hidden';
  return car.available ? 'Published' : 'Paused';
}

export function RenterListings() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const { user, logout, isAuthReady } = useAuth();
  const userId = user?.id;
  const participantContext = useMemo<MessagingParticipantContext | null>(() => {
    if (!user) return null;

    return {
      currentUserId: user.id,
      currentUserName: user.name,
      activeRole: 'renter',
    };
  }, [user]);

  const [cars, setCars] = useState<CarType[]>([]);
  const [archivedCars, setArchivedCars] = useState<ArchivedCar[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [ownerConversations, setOwnerConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [sortMode, setSortMode] = useState<SortMode>('latest');

  useEffect(() => {
    if (!isAuthReady) return;
    if (!user) navigate('/login?mode=list');
  }, [isAuthReady, navigate, user]);

  const loadPageData = useCallback(
    async (withSkeleton = false) => {
      if (!userId || !participantContext) return;
      if (withSkeleton) setIsLoading(true);

      try {
        const [ownerCars, ownerArchivedCars, ownerBookings, conversations] = await Promise.all([
          fetchOwnerListings(),
          fetchArchivedOwnerListings(),
          fetchOwnerBookings(),
          fetchConversations({ participantContext }),
        ]);

        setCars(ownerCars);
        setArchivedCars(ownerArchivedCars);
        setBookings(ownerBookings);
        setOwnerConversations(conversations);
      } catch {
        setCars([]);
        setArchivedCars([]);
        setBookings([]);
        setOwnerConversations([]);
      } finally {
        if (withSkeleton) {
          window.setTimeout(() => setIsLoading(false), 340);
        } else {
          setIsLoading(false);
        }
      }
    },
    [participantContext, userId]
  );

  useEffect(() => {
    if (!userId) return;
    const timer = window.setTimeout(() => loadPageData(true), 0);
    return () => window.clearTimeout(timer);
  }, [loadPageData, userId]);

  useEffect(() => {
    if (!participantContext) return;
    const initialTimer = window.setTimeout(() => {
      void fetchConversations({ participantContext })
        .then(setOwnerConversations)
        .catch(() => undefined);
    }, 0);
    const intervalId = window.setInterval(() => {
      void fetchConversations({ participantContext })
        .then(setOwnerConversations)
        .catch(() => undefined);
    }, 5000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [participantContext]);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const ownerListings = useMemo(() => cars.filter((car) => car.ownerId === userId), [cars, userId]);
  const ownerArchivedListings = useMemo(() => archivedCars.filter((car) => car.ownerId === userId), [archivedCars, userId]);
  const ownerBookings = useMemo(() => bookings.filter((booking) => booking.ownerId === userId), [bookings, userId]);
  const approvedBookings = useMemo(() => ownerBookings.filter((booking) => booking.status === 'approved'), [ownerBookings]);
  const today = useMemo(() => todayDateOnly(), []);

  const activeListingViews = useMemo<ListingView[]>(() => {
    return ownerListings.map((car, index) => {
      const seed = hash(car.id);
      const status = listingStatus(car);
      const includedKmPerDay = 180 + (seed % 4) * 30;
      const allowedZone = ZONES[(seed + 1) % ZONES.length];
      const supportsDriver = seed % 2 === 0;
      const imageUrl = car.imageUrls?.[0] || car.imageUrl || FALLBACK_IMAGES[index % FALLBACK_IMAGES.length];

      const nextAvailability =
        status === 'Paused'
          ? 'Paused by you'
          : status === 'Draft'
            ? 'Complete details to publish'
            : (() => {
                const upcoming = approvedBookings
                  .filter((booking) => booking.carId === car.id)
                  .filter((booking) => compareDateOnly(booking.endDate, today) > 0)
                  .sort((a, b) => compareDateOnly(a.startDate, b.startDate));

                if (!upcoming.length) return 'Available this week';
                return `Next open ${shortDateOnly(addDaysToDateOnly(upcoming[0].endDate, 1))}`;
              })();

      return { car, status, imageUrl, includedKmPerDay, allowedZone, supportsDriver, nextAvailability };
    });
  }, [approvedBookings, ownerListings, today]);

  const archivedListingViews = useMemo<ListingView[]>(() => {
    return ownerArchivedListings.map((car, index) => {
      const seed = hash(`archived_${car.id}`);
      const includedKmPerDay = 180 + (seed % 4) * 30;
      const allowedZone = ZONES[(seed + 1) % ZONES.length];
      const supportsDriver = seed % 2 === 0;
      const imageUrl = car.imageUrls?.[0] || car.imageUrl || FALLBACK_IMAGES[index % FALLBACK_IMAGES.length];
      const nextAvailability =
        car.archiveDaysRemaining === 1
          ? 'Permanent removal in 1 day'
          : `Permanent removal in ${car.archiveDaysRemaining} days`;

      return {
        car,
        status: 'Archived',
        imageUrl,
        includedKmPerDay,
        allowedZone,
        supportsDriver,
        nextAvailability,
        deletedAt: car.deletedAt,
        archiveExpiresAt: car.archiveExpiresAt,
        archiveDaysRemaining: car.archiveDaysRemaining,
      };
    });
  }, [ownerArchivedListings]);

  const listingViews = useMemo(() => [...activeListingViews, ...archivedListingViews], [activeListingViews, archivedListingViews]);

  const totalCount = listingViews.length;
  const publishedCount = listingViews.filter((item) => item.status === 'Published').length;
  const pausedCount = listingViews.filter((item) => item.status === 'Paused').length;
  const draftCount = listingViews.filter((item) => item.status === 'Draft').length;
  const reviewCount = listingViews.filter((item) => item.status === 'In Review').length;
  const hiddenCount = listingViews.filter((item) => item.status === 'Hidden').length;
  const archivedCount = listingViews.filter((item) => item.status === 'Archived').length;

  const filteredListings = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = listingViews.filter((item) => {
      if (statusFilter !== 'all') {
        const statusKey =
          item.status === 'In Review'
            ? 'review'
            : item.status === 'Hidden'
              ? 'hidden'
              : (item.status.toLowerCase() as FilterStatus);
        if (statusKey !== statusFilter) return false;
      }

      if (!query) return true;
      const haystack = [item.car.make, item.car.model, String(item.car.year), item.car.location, item.car.city].join(' ').toLowerCase();
      return haystack.includes(query);
    });

    return filtered.sort((a, b) => {
      if (sortMode === 'price_high') return b.car.pricePerDay - a.car.pricePerDay;
      if (sortMode === 'price_low') return a.car.pricePerDay - b.car.pricePerDay;

      const aTime =
        a.status === 'Archived'
          ? parseDate(a.deletedAt ?? '')?.getTime() ?? 0
          : parseDate(a.car.createdAt)?.getTime() ?? 0;
      const bTime =
        b.status === 'Archived'
          ? parseDate(b.deletedAt ?? '')?.getTime() ?? 0
          : parseDate(b.car.createdAt)?.getTime() ?? 0;

      return bTime - aTime;
    });
  }, [listingViews, search, sortMode, statusFilter]);

  const unreadCount = useMemo(() => ownerConversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0), [ownerConversations]);

  const notificationMeta = useMemo(() => {
    const pendingCount = ownerBookings.filter((booking) => booking.status === 'pending').length;
    const upcomingCount = ownerBookings.filter((booking) => {
      if (booking.status !== 'approved') return false;
      return compareDateOnly(booking.endDate, today) > 0;
    }).length;
    return { pendingCount, upcomingCount };
  }, [ownerBookings, today]);

  useEffect(() => {
    if (isLoading) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.listing-reveal', { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.62, stagger: 0.08, ease: 'power3.out' });
      gsap.fromTo('.listing-card-reveal', { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.58, stagger: 0.06, ease: 'power3.out' });
    }, pageRef);
    return () => ctx.revert();
  }, [filteredListings.length, isLoading, search, sortMode, statusFilter]);

  const handleToggleListing = async (car: CarType) => {
    try {
      const updated = await updateOwnerListing(car.id, { available: !car.available });
      setCars((previous) => previous.map((item) => (item.id === car.id ? updated : item)));
      if (!updated.available) {
        toast.success('Listing paused and hidden from renter search');
        return;
      }

      if (updated.adminStatus === 'review') {
        toast.success('Listing changes saved. It will stay off search until admin review is complete.');
        return;
      }

      if (updated.adminStatus === 'hidden') {
        toast.success('Listing is active in your studio, but still hidden until admin clears it.');
        return;
      }

      toast.success('Listing published and visible to renters');
    } catch {
      toast.error('Could not update listing availability right now.');
    }
  };

  const handleDelete = async (carId: string) => {
    const listingToArchive = cars.find((item) => item.id === carId);
  
    try {
      await deleteOwnerListing(carId);
  
      if (listingToArchive) {
        const now = new Date();
        const archiveExpiresAt = new Date(now);
        archiveExpiresAt.setDate(archiveExpiresAt.getDate() + 90);
  
        const archivedVersion: ArchivedCar = {
          ...listingToArchive,
          available: false,
          archived: true,
          deletedAt: now.toISOString(),
          archiveExpiresAt: archiveExpiresAt.toISOString(),
          archiveDaysRemaining: 90,
        };
  
        setCars((previous) => previous.filter((item) => item.id !== carId));
        setArchivedCars((previous) => [archivedVersion, ...previous]);
      } else {
        setCars((previous) => previous.filter((item) => item.id !== carId));
      }
  
      try {
        const archived = await fetchArchivedOwnerListings();
        setArchivedCars(archived);
      } catch {
        // keep optimistic archive state
      }
  
      toast.success('Listing archived for 90 days');
    } catch (error) {
      if (error instanceof ListingServiceError) {
        toast.error(error.message);
        return;
      }
  
      toast.error('Could not archive this listing right now.');
    }
  };

  const handleRestore = async (carId: string) => {
    try {
      const restored = await restoreOwnerListing(carId);
      setArchivedCars((previous) => previous.filter((item) => item.id !== carId));
      setCars((previous) => [restored, ...previous]);
      toast.success('Listing restored and visible to renters');
    } catch {
      toast.error('Could not restore this archived listing right now.');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login?mode=list');
  };

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setSortMode('latest');
  };

  if (!user) return null;

  const initials = initialsFromName(user.name);

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply" style={{ backgroundImage: NOISE_TEXTURE }} />

      <div className="relative z-20 pb-16">
        <nav className="pointer-events-none fixed left-1/2 top-5 z-50 w-[94%] max-w-[1240px] -translate-x-1/2 transition-all duration-700">
          <div
            className={`pointer-events-auto rounded-[2.6rem] border px-4 py-3 transition-all duration-700 sm:px-6 ${
              isScrolled
                ? 'border-[#2C2F33]/12 bg-[#F4EFE8]/84 text-[#121417] shadow-[0_24px_56px_rgba(18,20,23,0.22)] backdrop-blur-xl'
                : 'border-[#2C2F33]/12 bg-white/78 text-[#121417] backdrop-blur-xl'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <Link to="/renter/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.14em]">
                <Car className="size-5" />
                ROADEO
                <span className="rounded-full border border-current/25 px-2 py-0.5 text-[10px] uppercase tracking-[0.16em]">Owner Studio</span>
              </Link>

              <div className="hidden items-center gap-5 lg:flex">
                <Link to="/renter/dashboard" className="text-sm font-medium transition-colors hover:text-[#D85C2F]">Dashboard</Link>
                <Link to="/renter/listings" className="text-sm font-medium text-[#D85C2F]">Listings</Link>
                <Link to="/renter/bookings" className="text-sm font-medium transition-colors hover:text-[#D85C2F]">Bookings</Link>
                <Link to="/renter/messages" className="relative inline-flex text-sm font-medium transition-colors hover:text-[#D85C2F]">
                  Messages
                  {unreadCount > 0 && (
                    <span className="absolute -right-4 -top-2 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[9px] font-semibold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Link>
                <Link to="/renter/earnings" className="text-sm font-medium transition-colors hover:text-[#D85C2F]">Earnings</Link>
              </div>

              <div className="flex items-center gap-2 sm:gap-3">
                <Link
                  to="/rentee/dashboard"
                  className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#D85C2F]/36 bg-[#D85C2F]/16 px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#D85C2F] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                >
                  Rent a Car
                </Link>

                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-current/25 bg-white/10 transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                      aria-label="Notifications"
                    >
                      <Bell className="size-4" />
                      {notificationMeta.pendingCount + notificationMeta.upcomingCount > 0 && (
                        <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[10px] font-semibold text-white">
                          {notificationMeta.pendingCount + notificationMeta.upcomingCount > 9
                            ? '9+'
                            : notificationMeta.pendingCount + notificationMeta.upcomingCount}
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
                    {notificationMeta.pendingCount > 0 && (
                      <DropdownMenuItem
                        className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                        onSelect={() => navigate('/renter/bookings')}
                      >
                        {notificationMeta.pendingCount} request{notificationMeta.pendingCount > 1 ? 's' : ''} need approval
                      </DropdownMenuItem>
                    )}
                    {notificationMeta.upcomingCount > 0 && (
                      <DropdownMenuItem
                        className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                        onSelect={() => navigate('/renter/bookings')}
                      >
                        {notificationMeta.upcomingCount} upcoming approved booking{notificationMeta.upcomingCount > 1 ? 's' : ''}
                      </DropdownMenuItem>
                    )}
                    {notificationMeta.pendingCount === 0 && notificationMeta.upcomingCount === 0 && (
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
                      className="inline-flex h-10 items-center gap-1 rounded-full border border-current/25 bg-white/10 px-2.5 transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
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
                          <p>{user.name || 'Roadeo user'}</p>
                          <p className="text-xs text-[#2C2F33]/70">Renter</p>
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
                      onSelect={() => navigate('/renter/dashboard')}
                    >
                      Dashboard
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/renter/listings')}
                    >
                      Listings
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/renter/messages')}
                    >
                      Messages
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/renter/earnings')}
                    >
                      Earnings
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/renter/dashboard#support')}
                    >
                      <LifeBuoy className="mr-2 size-4" />
                      Support
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#D85C2F] focus:bg-[#D85C2F]/14 focus:text-[#D85C2F]"
                      onSelect={handleLogout}
                    >
                      Logout
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden">
              <Link to="/renter/dashboard" className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide">Dashboard</Link>
              <Link to="/renter/listings" className="inline-flex shrink-0 rounded-full border border-[#D85C2F]/38 bg-[#D85C2F]/16 px-3 py-1.5 text-xs font-medium tracking-wide text-[#D85C2F]">Listings</Link>
              <Link to="/renter/bookings" className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide">Bookings</Link>
              <Link to="/renter/messages" className="relative inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide">
                Messages
                {unreadCount > 0 && (
                  <span className="absolute -right-2 -top-2 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[9px] font-semibold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>
              <Link to="/renter/earnings" className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide">Earnings</Link>
            </div>
          </div>
        </nav>

        <section className="px-4 pt-36 sm:px-6 sm:pt-40">
          <div className="mx-auto w-[min(100%,1200px)]">
            <div className="listing-reveal rounded-[2.6rem] border border-[#2C2F33]/12 bg-white/76 p-6 shadow-[0_24px_58px_rgba(18,20,23,0.12)] backdrop-blur-xl sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-5">
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-[#2C2F33]/64">Owner portfolio</p>
                  <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-[2.8rem]">Your listings</h1>
                  <p className="mt-3 max-w-2xl text-sm text-[#2C2F33]/74 sm:text-base">
                    Keep your cars discoverable, track admin moderation, pause them when needed, and restore archived listings within 90 days.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/renter/listings/new"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
                  >
                    <Plus className="size-4" />
                    List your car
                  </Link>
                  <a
                    href="#listing-help"
                    className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                  >
                    How listing flow works
                  </a>
                </div>
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-7">
                <StatPill label="Total listings" value={totalCount} />
                <StatPill label="Published" value={publishedCount} tone="accent" />
                <StatPill label="Paused" value={pausedCount} />
                <StatPill label="Draft" value={draftCount} />
                <StatPill label="In review" value={reviewCount} />
                <StatPill label="Hidden" value={hiddenCount} />
                <StatPill label="Archived" value={archivedCount} />
              </div>
            </div>

            <div className="listing-reveal mt-6 rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-4 shadow-[0_18px_44px_rgba(18,20,23,0.09)] sm:p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <label className="relative block w-full lg:max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#2C2F33]/55" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by make, model, or location"
                    className="h-11 w-full rounded-full border border-[#2C2F33]/14 bg-white pl-10 pr-9 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/45 focus:border-[#D85C2F]/45"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-[#2C2F33]/14 text-[#2C2F33]/70 transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                      aria-label="Clear search"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-9 items-center gap-1 rounded-full border border-[#2C2F33]/14 bg-white px-3 text-xs font-semibold text-[#2C2F33]/76">
                    <Filter className="size-3.5" />
                    Filter
                  </span>

                  <select
                    value={sortMode}
                    onChange={(event) => setSortMode(event.target.value as SortMode)}
                    className="h-10 rounded-full border border-[#2C2F33]/14 bg-white px-3 text-xs font-semibold text-[#121417] outline-none transition-colors focus:border-[#D85C2F]/45"
                    aria-label="Sort listings"
                  >
                    <option value="latest">Latest</option>
                    <option value="price_high">Price high-low</option>
                    <option value="price_low">Price low-high</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <StatusFilterButton label="All" active={statusFilter === 'all'} onClick={() => setStatusFilter('all')} />
                <StatusFilterButton label="Published" active={statusFilter === 'published'} onClick={() => setStatusFilter('published')} />
                <StatusFilterButton label="Paused" active={statusFilter === 'paused'} onClick={() => setStatusFilter('paused')} />
                <StatusFilterButton label="Draft" active={statusFilter === 'draft'} onClick={() => setStatusFilter('draft')} />
                <StatusFilterButton label="In review" active={statusFilter === 'review'} onClick={() => setStatusFilter('review')} />
                <StatusFilterButton label="Hidden" active={statusFilter === 'hidden'} onClick={() => setStatusFilter('hidden')} />
                <StatusFilterButton label="Archived" active={statusFilter === 'archived'} onClick={() => setStatusFilter('archived')} />
              </div>
            </div>
          </div>
        </section>

        <section className="px-4 pb-14 pt-8 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)]">
            {isLoading ? (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <ListingSkeleton key={index} />
                ))}
              </div>
            ) : ownerListings.length === 0 && ownerArchivedListings.length === 0 ? (
              <div className="listing-reveal rounded-[2.4rem] border border-[#2C2F33]/12 bg-white/82 p-8 shadow-[0_22px_54px_rgba(18,20,23,0.11)] sm:p-10">
                <p className="text-xs uppercase tracking-[0.15em] text-[#2C2F33]/64">New owner state</p>
                <h2 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">Let’s get your first car listed.</h2>
                <p className="mt-3 max-w-2xl text-sm text-[#2C2F33]/75 sm:text-base">
                  It takes about 3 minutes to publish. Add details, upload photos, and set clear rules.
                </p>

                <div className="mt-6 grid gap-3 md:grid-cols-3">
                  <ChecklistPill icon={CircleDot} title="Add car details" copy="Make, model, year, and location." />
                  <ChecklistPill icon={CircleCheck} title="Upload photos" copy="Use clear exterior and interior shots." />
                  <ChecklistPill icon={Compass} title="Set rules" copy="Define km/day, travel zone, and driver option." />
                </div>

                <div className="mt-7 flex flex-wrap gap-3">
                  <Link
                    to="/renter/listings/new"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
                  >
                    <Plus className="size-4" />
                    Create Your First Listing
                  </Link>
                  <a
                    href="#listing-help"
                    className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                  >
                    See how listing approvals work
                  </a>
                </div>
              </div>
            ) : filteredListings.length === 0 ? (
              <div className="listing-reveal rounded-[2.2rem] border border-[#2C2F33]/12 bg-white/82 p-8 text-center shadow-[0_20px_48px_rgba(18,20,23,0.1)]">
                <p className="text-xl font-semibold">No listings match your filters</p>
                <p className="mt-2 text-sm text-[#2C2F33]/74">Try a wider filter or clear search terms.</p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {filteredListings.map((listing) => {
                  const actionButtonClass =
                    'inline-flex min-h-10 items-center justify-center gap-1 rounded-full border border-[#2C2F33]/14 bg-[#F4EFE8] px-3 text-xs font-medium text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white';

                  return (
                    <article key={`${listing.status}-${listing.car.id}`} className="listing-card-reveal overflow-hidden rounded-[2rem] border border-[#2C2F33]/12 bg-white shadow-[0_20px_48px_rgba(18,20,23,0.11)]">
                      <div className="relative h-56 overflow-hidden">
                        <img
                          src={listing.imageUrl}
                          alt={`${listing.car.make} ${listing.car.model}`}
                          loading="lazy"
                          className="h-full w-full object-cover"
                          onError={(event) => {
                            event.currentTarget.src = FALLBACK_IMAGES[0];
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#121417]/56 via-[#121417]/14 to-transparent" />
                        <span
                          className={`absolute right-4 top-4 rounded-full border px-3 py-1 text-xs font-semibold ${
                            listing.status === 'Published'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : listing.status === 'Paused'
                                ? 'border-amber-200 bg-amber-50 text-amber-700'
                                : listing.status === 'In Review'
                                  ? 'border-orange-200 bg-orange-50 text-orange-700'
                                  : listing.status === 'Hidden'
                                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : listing.status === 'Archived'
                                  ? 'border-slate-200 bg-slate-50 text-slate-700'
                                  : 'border-[#2C2F33]/20 bg-[#F4EFE8] text-[#2C2F33]'
                          }`}
                        >
                          {listing.status}
                        </span>
                        <span className="absolute bottom-4 left-4 rounded-full bg-[#121417]/84 px-3 py-1 text-xs font-semibold text-[#F4EFE8]">
                          ${listing.car.pricePerDay}/day
                        </span>
                      </div>

                      <div className="space-y-4 px-5 py-5">
                        <div>
                          <h3 className="text-xl font-semibold leading-tight">
                            {listing.car.make} {listing.car.model} {listing.car.year}
                          </h3>
                          <p className="mt-1 inline-flex items-center gap-1 text-sm text-[#2C2F33]/72">
                            <MapPin className="size-3.5" />
                            {listing.car.location || listing.car.city}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2 text-xs text-[#2C2F33]/80">
                          <span className="rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1">{listing.includedKmPerDay} km/day included</span>
                          <span className="rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1">Travel zone: {listing.allowedZone}</span>
                          <span className="rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1">{listing.supportsDriver ? 'Driver supported' : 'Self-drive only'}</span>
                          {listing.car.featuredByAdmin && (
                            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-indigo-700">Featured by Roadeo</span>
                          )}
                        </div>

                        <p className="text-xs text-[#2C2F33]/66">{listing.nextAvailability}</p>

                        {listing.car.adminStatus && listing.car.adminStatus !== 'approved' && (
                          <div className={`rounded-[1.25rem] border px-3 py-3 text-xs ${listing.car.adminStatus === 'review' ? 'border-orange-200 bg-orange-50 text-orange-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
                            {listing.car.adminStatus === 'review'
                              ? listing.car.adminStatusReason || 'Your listing is waiting for admin review before renters can see it.'
                              : listing.car.adminStatusReason || 'This listing is hidden from renter search until admin clears it.'}
                          </div>
                        )}

                        {listing.status === 'Archived' && listing.deletedAt && (
                          <p className="text-xs text-[#2C2F33]/60">
                            Archived on {shortDate(listing.deletedAt)} · Expires {listing.archiveExpiresAt ? shortDate(listing.archiveExpiresAt) : 'soon'}
                          </p>
                        )}

                        {listing.status === 'Archived' ? (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleRestore(listing.car.id)}
                              className={actionButtonClass}
                            >
                              <ArchiveRestore className="size-3.5" />
                              Restore
                            </button>

                            <Link to={`/renter/car/${listing.car.id}`} className={actionButtonClass}>
                              View
                            </Link>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <Link to={`/renter/listings/edit/${listing.car.id}`} className={actionButtonClass}>
                              <Pencil className="size-3.5" />
                              Edit
                            </Link>

                            <button type="button" onClick={() => handleToggleListing(listing.car)} className={actionButtonClass}>
                              {listing.car.available ? 'Pause listing' : listing.car.adminStatus === 'approved' ? 'Resume listing' : 'Keep active'}
                            </button>

                            <Link to={`/renter/car/${listing.car.id}`} className={actionButtonClass}>
                              View
                            </Link>

                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <button type="button" className={actionButtonClass}>
                                  <Trash2 className="size-3.5" />
                                  Archive
                                </button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Archive listing</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This listing will be removed from renter search and stored in your archive for 90 days. You can restore it anytime before it expires.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction className="bg-[#D85C2F] text-white hover:bg-[#121417]" onClick={() => handleDelete(listing.car.id)}>
                                    Archive listing
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section id="listing-help" className="px-4 pb-20 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)] rounded-[2.4rem] bg-[#121417] px-6 py-8 text-[#F4EFE8] shadow-[0_26px_62px_rgba(18,20,23,0.28)] sm:px-8 sm:py-10">
            <p className="text-xs uppercase tracking-[0.14em] text-[#F4EFE8]/64">How hosting works</p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">List. Approve. Hand off. Earn.</h2>

            <div className="mt-6 grid gap-3 md:grid-cols-3">
              <HelpCard title="List your car" copy="Add your details, photos, and a daily rate that fits your goals." />
              <HelpCard title="Set clear rules" copy="Define km/day, travel zone, and driver options to stay in control." />
              <HelpCard title="Approve requests" copy="Review each request and confirm only the trips you want to host." />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function StatPill({ label, value, tone = 'default' }: { label: string; value: number; tone?: 'default' | 'accent' }) {
  return (
    <div className={`rounded-[1.6rem] border px-4 py-4 shadow-[0_12px_28px_rgba(18,20,23,0.06)] ${tone === 'accent' ? 'border-[#D85C2F]/25 bg-[#D85C2F]/12 text-[#121417]' : 'border-[#2C2F33]/12 bg-white text-[#121417]'}`}>
      <p className="text-xs uppercase tracking-[0.12em] text-[#2C2F33]/66">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function StatusFilterButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 ${active ? 'border-[#D85C2F]/34 bg-[#D85C2F]/15 text-[#D85C2F]' : 'border-[#2C2F33]/14 bg-white text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white'}`}
    >
      {label}
    </button>
  );
}

function ChecklistPill({ icon: Icon, title, copy }: { icon: ComponentType<{ className?: string }>; title: string; copy: string }) {
  return (
    <div className="rounded-[1.5rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
      <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#D85C2F]/14 text-[#D85C2F]">
        <Icon className="size-4" />
      </div>
      <p className="mt-3 text-sm font-semibold text-[#121417]">{title}</p>
      <p className="mt-1 text-xs text-[#2C2F33]/72">{copy}</p>
    </div>
  );
}

function HelpCard({ title, copy }: { title: string; copy: string }) {
  return (
    <article className="rounded-[1.8rem] border border-white/14 bg-white/10 p-5 backdrop-blur">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-[#F4EFE8]/78">{copy}</p>
    </article>
  );
}

function ListingSkeleton() {
  return (
    <article className="overflow-hidden rounded-[2rem] border border-[#2C2F33]/12 bg-white shadow-[0_20px_48px_rgba(18,20,23,0.08)]">
      <div className="h-56 animate-pulse bg-[#2C2F33]/10" />
      <div className="space-y-3 px-5 py-5">
        <div className="h-6 w-40 animate-pulse rounded-full bg-[#2C2F33]/10" />
        <div className="h-4 w-32 animate-pulse rounded-full bg-[#2C2F33]/10" />
        <div className="h-8 animate-pulse rounded-2xl bg-[#2C2F33]/10" />
        <div className="h-8 animate-pulse rounded-2xl bg-[#2C2F33]/10" />
        <div className="grid grid-cols-2 gap-2">
          <div className="h-10 animate-pulse rounded-full bg-[#2C2F33]/10" />
          <div className="h-10 animate-pulse rounded-full bg-[#2C2F33]/10" />
        </div>
      </div>
    </article>
  );
}
