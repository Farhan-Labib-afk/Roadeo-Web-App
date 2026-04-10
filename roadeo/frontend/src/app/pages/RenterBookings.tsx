import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Bell,
  CalendarDays,
  Car,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Filter,
  LifeBuoy,
  MapPin,
  MessageCircle,
  Search,
  UserCircle2,
  X,
  XCircle,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { useAuth } from '../context/authShared';
import {
  approveBookingRequest,
  BookingServiceError,
  cancelBookingRequest,
  completeBookingRequest,
  fetchOwnerBookings,
  rejectBookingRequest,
} from '../services/bookingService';
import {
  buildCreateConversationPayloadForBooking,
  fetchConversations,
  getOrCreateConversation,
  MessagingServiceError,
  type MessagingParticipantContext,
} from '../services/messagingService';
import { buildInboxPath } from '../services/messagingNavigation';
import type { Booking, Car as CarType, Conversation } from '../types';
import { toast } from 'sonner';
import { readAuthToken } from '../services/authStorage';

type TabKey = 'pending' | 'approved' | 'history';
type SortMode = 'latest' | 'start_soonest' | 'price_high' | 'price_low';

type BookingCardView = {
  booking: Booking;
  car: CarType | null;
  carTitle: string;
  carLocation: string;
  carImage: string;
  tripDurationDays: number;
  unreadCount: number;
};

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

const FALLBACK_IMAGES = [
  'https://images.unsplash.com/photo-1493238792000-8113da705763?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1542282088-fe8426682b8f?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=1200&q=80',
];

const DAY_MS = 24 * 60 * 60 * 1000;
function parseDate(value: string): Date | null {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function floorDay(value: Date): Date {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
}

function formatDateRange(startDate: string, endDate: string): string {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (!start || !end) return 'Dates pending';
  const formatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  return `${formatter.format(start)} - ${formatter.format(end)}`;
}

function daysBetween(startDate: string, endDate: string): number {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (!start || !end) return 1;
  return Math.max(1, Math.ceil((end.getTime() - start.getTime()) / DAY_MS));
}

function formatRequestedDate(value: string): string {
  const parsed = parseDate(value);
  if (!parsed) return 'Recent request';

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

function startsInLabel(startDate: string): string {
  const start = parseDate(startDate);
  if (!start) return 'Trip dates pending';

  const today = floorDay(new Date());
  const tripStart = floorDay(start);
  const deltaDays = Math.ceil((tripStart.getTime() - today.getTime()) / DAY_MS);

  if (deltaDays > 1) return `Starts in ${deltaDays} days`;
  if (deltaDays === 1) return 'Starts tomorrow';
  if (deltaDays === 0) return 'Starts today';
  return 'Trip in progress';
}

function initialsFromName(name?: string): string {
  if (!name) return 'OS';
  const parts = name.split(' ').filter(Boolean).slice(0, 2);
  if (!parts.length) return 'OS';
  return parts.map((part) => part[0].toUpperCase()).join('');
}

function statusLabel(status: Booking['status']): string {
  if (status === 'pending') return 'Pending';
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  if (status === 'completed') return 'Completed';
  return 'Cancelled';
}

function statusChipClass(status: Booking['status']): string {
  if (status === 'pending') return 'border-[#D85C2F]/32 bg-[#D85C2F]/14 text-[#D85C2F]';
  if (status === 'approved') return 'border-[#D85C2F]/38 bg-[#D85C2F]/18 text-[#D85C2F]';
  if (status === 'completed') return 'border-[#2C2F33]/18 bg-[#2C2F33]/12 text-[#2C2F33]/86';
  if (status === 'rejected') return 'border-[#2C2F33]/18 bg-[#2C2F33]/10 text-[#2C2F33]/84';
  return 'border-[#2C2F33]/14 bg-white text-[#2C2F33]/76';
}

function sortBookingsByRecentActivity(bookings: Booking[]): Booking[] {
  return [...bookings].sort(
    (a, b) =>
      (parseDate(b.createdAt)?.getTime() ?? 0) -
      (parseDate(a.createdAt)?.getTime() ?? 0)
  );
}

export function RenterBookings() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const loadingTimerRef = useRef<number | null>(null);

  const navigate = useNavigate();
  const { user, logout, isAuthReady } = useAuth();
  const participantContext = useMemo<MessagingParticipantContext | null>(() => {
    if (!user) {
      return null;
    }

    return {
      currentUserId: user.id,
      currentUserName: user.name,
      activeRole: 'renter',
    };
  }, [user]);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [cars, setCars] = useState<CarType[]>([]);
  const [ownerConversations, setOwnerConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>('pending');
  const [searchValue, setSearchValue] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('latest');

  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [mutatingBookingId, setMutatingBookingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthReady) return;
    if (!user) navigate('/login?mode=list');
  }, [isAuthReady, navigate, user]);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const loadOwnerConversationSummaries = useCallback(async () => {
    if (!participantContext) {
      setOwnerConversations([]);
      return;
    }

    const authToken = readAuthToken();
    if (!authToken) {
      setOwnerConversations([]);
      return;
    }

    try {
      const conversations = await fetchConversations({ participantContext });
      setOwnerConversations(conversations);
    } catch {
      // Keep the last successful summary snapshot on background fetch failures.
    }
  }, [participantContext]);

  const loadOwnerBookings = useCallback(
    async (showSkeleton: boolean) => {
      if (!user) return;

      if (loadingTimerRef.current) {
        window.clearTimeout(loadingTimerRef.current);
        loadingTimerRef.current = null;
      }

      if (showSkeleton) setIsLoading(true);
      setErrorMessage(null);

      try {
        const authToken = readAuthToken();
        const resolvedBookings = sortBookingsByRecentActivity(
          await fetchOwnerBookings(undefined, authToken ? { token: authToken } : undefined)
        );

        setCars(
          resolvedBookings
            .map((booking) => booking.car)
            .filter((car): car is CarType => Boolean(car))
        );
        setBookings(resolvedBookings);

        if (showSkeleton) {
          loadingTimerRef.current = window.setTimeout(() => {
            setIsLoading(false);
            loadingTimerRef.current = null;
          }, 340);
        } else {
          setIsLoading(false);
        }
      } catch {
        setErrorMessage('Could not load booking requests right now.');
        setIsLoading(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (!user) return;
    const initialLoadId = window.setTimeout(() => {
      void loadOwnerBookings(true);
    }, 0);
    const initialConversationsLoadId = window.setTimeout(() => {
      void loadOwnerConversationSummaries();
    }, 0);
    const intervalId = window.setInterval(() => {
      void loadOwnerConversationSummaries();
    }, 5000);
    return () => {
      window.clearTimeout(initialLoadId);
      window.clearTimeout(initialConversationsLoadId);
      window.clearInterval(intervalId);
    };
  }, [loadOwnerBookings, loadOwnerConversationSummaries, user]);

  useEffect(() => {
    return () => {
      if (loadingTimerRef.current) {
        window.clearTimeout(loadingTimerRef.current);
        loadingTimerRef.current = null;
      }
    };
  }, []);

  const conversationsByBookingKey = useMemo(() => {
    const map = new Map<string, Conversation>();
    ownerConversations.forEach((conversation) => {
      const key = `${conversation.participants.renteeId}_${conversation.carId}`;
      map.set(key, conversation);
    });
    return map;
  }, [ownerConversations]);

  const bookingsView = useMemo<BookingCardView[]>(() => {
    const carsById = new Map(cars.map((car) => [car.id, car]));

    return bookings.map((booking, index) => {
      const car = booking.car ?? carsById.get(booking.carId) ?? null;
      const conversationKey = `${booking.renteeId}_${booking.carId}`;
      const unreadCount = conversationsByBookingKey.get(conversationKey)?.unreadCount || 0;
      const imageFromCar = car?.imageUrls?.[0] || car?.imageUrl;

      return {
        booking,
        car,
        carTitle: car ? `${car.make} ${car.model} ${car.year}` : 'Listing pending details',
        carLocation: car?.location || car?.city || 'Pickup location shared after approval',
        carImage: imageFromCar || FALLBACK_IMAGES[index % FALLBACK_IMAGES.length],
        tripDurationDays: daysBetween(booking.startDate, booking.endDate),
        unreadCount,
      };
    });
  }, [bookings, cars, conversationsByBookingKey]);

  const pendingRows = useMemo(
    () => bookingsView.filter((row) => row.booking.status === 'pending'),
    [bookingsView]
  );

  const approvedRows = useMemo(
    () => bookingsView.filter((row) => row.booking.status === 'approved'),
    [bookingsView]
  );

  const historyRows = useMemo(
    () =>
      bookingsView.filter((row) =>
        ['rejected', 'completed', 'cancelled'].includes(row.booking.status)
      ),
    [bookingsView]
  );

  const currentRows = useMemo(() => {
    if (activeTab === 'pending') return pendingRows;
    if (activeTab === 'approved') return approvedRows;
    return historyRows;
  }, [activeTab, approvedRows, historyRows, pendingRows]);

  const filteredRows = useMemo(() => {
    const query = searchValue.trim().toLowerCase();

    const searched = currentRows.filter((row) => {
      if (!query) return true;
      const haystack = [
        row.booking.renteeName,
        row.booking.renteeEmail,
        row.carTitle,
        row.carLocation,
        row.booking.message || '',
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });

    return searched.sort((a, b) => {
      if (sortMode === 'start_soonest') {
        return (
          (parseDate(a.booking.startDate)?.getTime() ?? Number.POSITIVE_INFINITY) -
          (parseDate(b.booking.startDate)?.getTime() ?? Number.POSITIVE_INFINITY)
        );
      }
      if (sortMode === 'price_high') {
        return b.booking.totalPrice - a.booking.totalPrice;
      }
      if (sortMode === 'price_low') {
        return a.booking.totalPrice - b.booking.totalPrice;
      }

      return (
        (parseDate(b.booking.updatedAt)?.getTime() ?? 0) -
        (parseDate(a.booking.updatedAt)?.getTime() ?? 0)
      );
    });
  }, [currentRows, searchValue, sortMode]);

  const historyGroups = useMemo(() => {
    const now = new Date();
    const thisMonth: BookingCardView[] = [];
    const earlier: BookingCardView[] = [];

    filteredRows.forEach((row) => {
      const referenceDate = parseDate(row.booking.updatedAt) || parseDate(row.booking.endDate);
      if (!referenceDate) {
        earlier.push(row);
        return;
      }

      if (
        referenceDate.getMonth() === now.getMonth() &&
        referenceDate.getFullYear() === now.getFullYear()
      ) {
        thisMonth.push(row);
        return;
      }

      earlier.push(row);
    });

    return { thisMonth, earlier };
  }, [filteredRows]);

  const totalUnread = useMemo(
    () => ownerConversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0),
    [ownerConversations]
  );

  const upcomingApprovedCount = useMemo(() => {
    const today = floorDay(new Date());
    return approvedRows.filter((row) => {
      const endDate = parseDate(row.booking.endDate);
      return endDate ? floorDay(endDate) >= today : false;
    }).length;
  }, [approvedRows]);

  useEffect(() => {
    if (isLoading || errorMessage) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.bookings-reveal',
        { y: 22, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.64, stagger: 0.08, ease: 'power3.out' }
      );
      gsap.fromTo(
        '.booking-card-reveal',
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.56, stagger: 0.06, ease: 'power3.out' }
      );
    }, pageRef);

    return () => ctx.revert();
  }, [activeTab, errorMessage, filteredRows.length, isLoading, searchValue, sortMode]);

  const clearSearch = () => setSearchValue('');

  const applyUpdatedBooking = useCallback((updated: Booking) => {
    setBookings((current) =>
      sortBookingsByRecentActivity(
        current.map((item) => (item.id === updated.id ? updated : item))
      )
    );
  }, []);

  const handleBookingMutationError = useCallback(
    (error: unknown, fallbackMessage: string) => {
      if (error instanceof BookingServiceError) {
        if (error.status === 401 || error.code === 'UNAUTHORIZED') {
          toast.error('Please sign in again to manage booking requests.');
          navigate('/login?mode=list');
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

  const handleApprove = async (booking: Booking) => {
    if (mutatingBookingId) return;

    setMutatingBookingId(booking.id);

    try {
      const authToken = readAuthToken();
      if (!authToken) {
        toast.error('Please sign in again to manage booking requests.');
        navigate('/login?mode=list');
        return;
      }

      const approvedBooking = await approveBookingRequest(booking.id);
      applyUpdatedBooking(approvedBooking);
      toast.success('Request approved');
    } catch (error) {
      handleBookingMutationError(error, 'Could not approve request. Please try again.');
    } finally {
      setMutatingBookingId((current) => (current === booking.id ? null : current));
    }
  };

  const openRejectDialog = (booking: Booking) => {
    setSelectedBooking(booking);
    setRejectNote('');
    setShowRejectDialog(true);
  };

  const closeRejectDialog = () => {
    setShowRejectDialog(false);
    setSelectedBooking(null);
    setRejectNote('');
  };

  const handleConfirmReject = async () => {
    if (!selectedBooking) return;
    if (mutatingBookingId) return;

    setMutatingBookingId(selectedBooking.id);

    try {
      const authToken = readAuthToken();

      if (!authToken) {
        toast.error('Please sign in again to manage booking requests.');
        navigate('/login?mode=list');
        return;
      }

      const rejectedBooking = await rejectBookingRequest(
        selectedBooking.id,
        rejectNote.trim()
      );
      applyUpdatedBooking(rejectedBooking);
      closeRejectDialog();
      toast.success('Request declined');
    } catch (error) {
      handleBookingMutationError(error, 'Could not reject request. Please try again.');
    } finally {
      setMutatingBookingId((current) =>
        current === selectedBooking.id ? null : current
      );
    }
  };

  const handleComplete = async (booking: Booking) => {
    if (mutatingBookingId) return;
    setMutatingBookingId(booking.id);
    try {
      const completed = await completeBookingRequest(booking.id);
      applyUpdatedBooking(completed);
      toast.success('Trip marked as completed');
    } catch (error) {
      handleBookingMutationError(error, 'Could not complete this booking. Please try again.');
    } finally {
      setMutatingBookingId((current) => (current === booking.id ? null : current));
    }
  };

  const handleCancelApproved = async (booking: Booking) => {
    if (mutatingBookingId) return;
    setMutatingBookingId(booking.id);
    try {
      const cancelled = await cancelBookingRequest(booking.id);
      applyUpdatedBooking(cancelled);
      toast.success('Booking cancelled');
    } catch (error) {
      handleBookingMutationError(error, 'Could not cancel booking. Please try again.');
    } finally {
      setMutatingBookingId((current) => (current === booking.id ? null : current));
    }
  };

  const handleMessageRentee = (booking: Booking) => {
    if (!user) {
      navigate('/login?mode=list');
      return;
    }

    if (!participantContext || !readAuthToken()) {
      toast.error('Sign in again to message this rentee.');
      return;
    }

    void (async () => {
      try {
        const conversation = await getOrCreateConversation(
          buildCreateConversationPayloadForBooking(booking)
        );
        navigate(buildInboxPath('renter', conversation.id, { carId: booking.carId }));
      } catch (error) {
        if (error instanceof MessagingServiceError) {
          if (error.status === 401) {
            toast.error('Sign in again to message this rentee.');
            return;
          }

          if (error.status === 403) {
            toast.error('You are not allowed to message this rentee right now.');
            return;
          }

          toast.error(error.message || 'Could not open this conversation right now.');
          return;
        }

        toast.error('Could not open this conversation right now.');
      }
    })();
  };

  const handleLogout = () => {
    logout();
    navigate('/login?mode=list');
  };

  if (!user) return null;

  const initials = initialsFromName(user.name);

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div
        className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply"
        style={{ backgroundImage: NOISE_TEXTURE }}
      />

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
              <Link
                to="/renter/dashboard"
                className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.14em]"
              >
                <Car className="size-5" />
                ROADEO
                <span className="rounded-full border border-current/25 px-2 py-0.5 text-[10px] uppercase tracking-[0.16em]">
                  Owner Studio
                </span>
              </Link>

              <div className="hidden items-center gap-5 lg:flex">
                <Link
                  to="/renter/dashboard"
                  className="text-sm font-medium transition-colors hover:text-[#D85C2F]"
                >
                  Dashboard
                </Link>

                <Link
                  to="/renter/listings"
                  className="text-sm font-medium transition-colors hover:text-[#D85C2F]"
                >
                  Listings
                </Link>
                <Link to="/renter/bookings" className="text-sm font-medium text-[#D85C2F]">
                  Bookings
                </Link>
                <Link
                  to="/renter/messages"
                  className="relative inline-flex text-sm font-medium transition-colors hover:text-[#D85C2F]"
                >
                  Messages
                  {totalUnread > 0 && (
                    <span className="absolute -right-4 -top-2 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[9px] font-semibold text-white">
                      {totalUnread > 9 ? '9+' : totalUnread}
                    </span>
                  )}
                </Link>
                <Link
                  to="/renter/earnings"
                  className="text-sm font-medium transition-colors hover:text-[#D85C2F]"
                >
                  Earnings
                </Link>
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
                      {pendingRows.length + upcomingApprovedCount > 0 && (
                        <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[10px] font-semibold text-white">
                          {pendingRows.length + upcomingApprovedCount > 9 ? '9+' : pendingRows.length + upcomingApprovedCount}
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
                    {pendingRows.length > 0 && (
                      <DropdownMenuItem
                        className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                        onSelect={() => {
                          setActiveTab('pending');
                          const panel = document.getElementById('requests-panel');
                          if (panel) {
                            panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            return;
                          }
                          navigate('/renter/bookings');
                        }}
                      >
                        {pendingRows.length} request{pendingRows.length > 1 ? 's' : ''} need approval
                      </DropdownMenuItem>
                    )}
                    {upcomingApprovedCount > 0 && (
                      <DropdownMenuItem
                        className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                        onSelect={() => {
                          setActiveTab('approved');
                          const panel = document.getElementById('requests-panel');
                          if (panel) {
                            panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            return;
                          }
                          navigate('/renter/bookings');
                        }}
                      >
                        {upcomingApprovedCount} upcoming approved booking
                        {upcomingApprovedCount > 1 ? 's' : ''}
                      </DropdownMenuItem>
                    )}
                    {pendingRows.length === 0 &&
                      upcomingApprovedCount === 0 && (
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
              <Link
                to="/renter/dashboard"
                className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide"
              >
                Dashboard
              </Link>

              <Link
                to="/renter/listings"
                className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide"
              >
                Listings
              </Link>
              <Link
                to="/renter/bookings"
                className="inline-flex shrink-0 rounded-full border border-[#D85C2F]/38 bg-[#D85C2F]/16 px-3 py-1.5 text-xs font-medium tracking-wide text-[#D85C2F]"
              >
                Bookings
              </Link>
              <Link
                to="/renter/messages"
                className="relative inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide"
              >
                Messages
                {totalUnread > 0 && (
                  <span className="absolute -right-2 -top-2 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[9px] font-semibold text-white">
                    {totalUnread > 9 ? '9+' : totalUnread}
                  </span>
                )}
              </Link>
              <Link
                to="/renter/earnings"
                className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide"
              >
                Earnings
              </Link>
            </div>
          </div>
        </nav>

        <section className="px-4 pt-36 sm:px-6 sm:pt-40">
          <div className="mx-auto w-[min(100%,1200px)]">
            <div className="bookings-reveal rounded-[2.6rem] border border-[#2C2F33]/12 bg-white/78 p-6 shadow-[0_24px_58px_rgba(18,20,23,0.12)] backdrop-blur-xl sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-5">
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-[#2C2F33]/64">
                    Owner requests studio
                  </p>
                  <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-[2.8rem]">
                    Booking requests
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm text-[#2C2F33]/74 sm:text-base">
                    Review pending requests, manage confirmed trips, and keep your hosting flow calm and clear.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/renter/listings"
                    className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                  >
                    Manage listings
                  </Link>
                  <Link
                    to="/renter/messages"
                    className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
                  >
                    Open messages
                  </Link>
                </div>
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <StatPill label="Pending" value={pendingRows.length} tone="accent" />
                <StatPill label="Approved" value={approvedRows.length} />
                <StatPill label="History" value={historyRows.length} />
              </div>
            </div>

            <div className="bookings-reveal mt-6 rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-4 shadow-[0_18px_44px_rgba(18,20,23,0.09)] sm:p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <label className="relative block w-full lg:max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#2C2F33]/55" />
                  <input
                    value={searchValue}
                    onChange={(event) => setSearchValue(event.target.value)}
                    placeholder="Search by rentee, car, or location"
                    className="h-11 w-full rounded-full border border-[#2C2F33]/14 bg-white pl-10 pr-9 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/45 focus:border-[#D85C2F]/45"
                  />
                  {searchValue && (
                    <button
                      type="button"
                      onClick={clearSearch}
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
                    Sort
                  </span>
                  <select
                    value={sortMode}
                    onChange={(event) => setSortMode(event.target.value as SortMode)}
                    className="h-10 rounded-full border border-[#2C2F33]/14 bg-white px-3 text-xs font-semibold text-[#121417] outline-none transition-colors focus:border-[#D85C2F]/45"
                    aria-label="Sort bookings"
                  >
                    <option value="latest">Latest</option>
                    <option value="start_soonest">Trip start soonest</option>
                    <option value="price_high">Price high-low</option>
                    <option value="price_low">Price low-high</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 inline-flex w-full rounded-full border border-[#2C2F33]/12 bg-white p-1 sm:w-auto">
                <TabButton
                  label={`Pending (${pendingRows.length})`}
                  active={activeTab === 'pending'}
                  onClick={() => setActiveTab('pending')}
                />
                <TabButton
                  label={`Approved (${approvedRows.length})`}
                  active={activeTab === 'approved'}
                  onClick={() => setActiveTab('approved')}
                />
                <TabButton
                  label={`History (${historyRows.length})`}
                  active={activeTab === 'history'}
                  onClick={() => setActiveTab('history')}
                />
              </div>
            </div>
          </div>
        </section>

        <section id="requests-panel" className="px-4 pb-20 pt-8 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)]">
            {errorMessage ? (
              <div className="bookings-reveal rounded-[2rem] border border-[#2C2F33]/12 bg-white/82 p-8 text-center shadow-[0_20px_48px_rgba(18,20,23,0.1)]">
                <p className="text-xl font-semibold text-[#121417]">{errorMessage}</p>
                <p className="mt-2 text-sm text-[#2C2F33]/74">Please try loading your requests again.</p>
                <button
                  type="button"
                  onClick={() => void loadOwnerBookings(true)}
                  className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                >
                  Retry
                </button>
              </div>
            ) : isLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 3 }).map((_, index) => (
                  <BookingSkeleton key={index} />
                ))}
              </div>
            ) : filteredRows.length === 0 ? (
              searchValue.trim() ? (
                <div className="bookings-reveal rounded-[2rem] border border-[#2C2F33]/12 bg-white/82 p-8 text-center shadow-[0_20px_48px_rgba(18,20,23,0.1)]">
                  <p className="text-xl font-semibold text-[#121417]">No results for current search</p>
                  <p className="mt-2 text-sm text-[#2C2F33]/74">Try a wider query or clear the search term.</p>
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <div className="bookings-reveal rounded-[2rem] border border-[#2C2F33]/12 bg-white/82 p-8 text-center shadow-[0_20px_48px_rgba(18,20,23,0.1)]">
                  <p className="text-xl font-semibold text-[#121417]">
                    {activeTab === 'pending' && 'No pending requests right now.'}
                    {activeTab === 'approved' && 'No approved bookings yet.'}
                    {activeTab === 'history' && 'No booking history yet.'}
                  </p>
                  <p className="mt-2 text-sm text-[#2C2F33]/74">
                    {activeTab === 'pending' &&
                      'New requests will appear here when rentees ask to book your listings.'}
                    {activeTab === 'approved' &&
                      'Approved trips will appear here with upcoming date context.'}
                    {activeTab === 'history' &&
                      'Completed, rejected, or cancelled requests will appear here.'}
                  </p>
                </div>
              )
            ) : activeTab === 'pending' ? (
              <div className="space-y-4">
                {filteredRows.map((row) => (
                  <PendingBookingCard
                    key={row.booking.id}
                    row={row}
                    onApprove={() => handleApprove(row.booking)}
                    onReject={() => openRejectDialog(row.booking)}
                    onMessage={() => handleMessageRentee(row.booking)}
                    isMutating={mutatingBookingId === row.booking.id}
                  />
                ))}
              </div>
            ) : activeTab === 'approved' ? (
              <div className="space-y-4">
                {filteredRows.map((row) => (
                  <ApprovedBookingCard
                    key={row.booking.id}
                    row={row}
                    onComplete={() => handleComplete(row.booking)}
                    onCancel={() => handleCancelApproved(row.booking)}
                    onMessage={() => handleMessageRentee(row.booking)}
                    isMutating={mutatingBookingId === row.booking.id}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-8">
                <TimelineGroup title="This Month" rows={historyGroups.thisMonth} />
                <TimelineGroup title="Earlier" rows={historyGroups.earlier} />
              </div>
            )}
          </div>
        </section>
      </div>

      <Dialog open={showRejectDialog} onOpenChange={(open) => (open ? setShowRejectDialog(true) : closeRejectDialog())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Decline request</DialogTitle>
            <DialogDescription>
              Add a clear reason so the rentee understands why this request cannot be approved.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="reject-note">Message to rentee</Label>
            <Textarea
              id="reject-note"
              rows={4}
              value={rejectNote}
              onChange={(event) => setRejectNote(event.target.value)}
              placeholder="Explain why the request was declined."
            />
          </div>

          <DialogFooter>
            <button
              type="button"
              onClick={closeRejectDialog}
              disabled={mutatingBookingId === selectedBooking?.id}
              className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-4 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmReject}
              disabled={mutatingBookingId === selectedBooking?.id || !rejectNote.trim()}
              className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-4 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
            >
              {mutatingBookingId === selectedBooking?.id ? 'Declining...' : 'Confirm decline'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatPill({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: number;
  tone?: 'default' | 'accent';
}) {
  return (
    <div
      className={`rounded-[1.6rem] border px-4 py-4 shadow-[0_12px_28px_rgba(18,20,23,0.06)] ${
        tone === 'accent'
          ? 'border-[#D85C2F]/25 bg-[#D85C2F]/12 text-[#121417]'
          : 'border-[#2C2F33]/12 bg-white text-[#121417]'
      }`}
    >
      <p className="text-xs uppercase tracking-[0.12em] text-[#2C2F33]/66">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function TabButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 rounded-full px-3 py-2 text-xs font-semibold transition-colors sm:flex-none sm:px-4 ${
        active
          ? 'bg-[#D85C2F] text-white'
          : 'text-[#121417] hover:bg-[#121417] hover:text-white'
      }`}
    >
      {label}
    </button>
  );
}

function BookingMetaRow({ row }: { row: BookingCardView }) {
  return (
    <div className="grid gap-2 text-xs text-[#2C2F33]/78 sm:grid-cols-2 lg:grid-cols-4">
      <span className="inline-flex items-center gap-1 rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1">
        <CalendarDays className="size-3.5 text-[#D85C2F]" />
        {formatDateRange(row.booking.startDate, row.booking.endDate)}
      </span>
      <span className="inline-flex items-center gap-1 rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1">
        <Clock3 className="size-3.5 text-[#D85C2F]" />
        {row.tripDurationDays} day{row.tripDurationDays > 1 ? 's' : ''}
      </span>
      <span className="inline-flex items-center gap-1 rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1">
        <MapPin className="size-3.5 text-[#D85C2F]" />
        {row.carLocation}
      </span>
      <span className="inline-flex items-center gap-1 rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1">
        ${row.booking.totalPrice.toFixed(0)} total
      </span>
    </div>
  );
}

function PendingBookingCard({
  row,
  onApprove,
  onReject,
  onMessage,
  isMutating,
}: {
  row: BookingCardView;
  onApprove: () => void;
  onReject: () => void;
  onMessage: () => void;
  isMutating: boolean;
}) {
  return (
    <article className="booking-card-reveal overflow-hidden rounded-[2rem] border border-[#2C2F33]/12 bg-white shadow-[0_20px_48px_rgba(18,20,23,0.11)]">
      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-5">
        <div className="relative h-48 overflow-hidden rounded-[1.6rem] sm:h-52 lg:h-full">
          <img
            src={row.carImage}
            alt={row.carTitle}
            loading="lazy"
            className="h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.src = FALLBACK_IMAGES[0];
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#121417]/54 via-[#121417]/10 to-transparent" />
          <div className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full border border-[#D85C2F]/34 bg-[#D85C2F]/18 px-3 py-1 text-[11px] font-semibold text-[#D85C2F]">
            <span className="inline-flex h-2 w-2 rounded-full bg-[#D85C2F]" />
            Pending approval
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold leading-tight text-[#121417]">{row.carTitle}</h2>
              <p className="mt-1 text-sm text-[#2C2F33]/74">
                Request from {row.booking.renteeName} ({row.booking.renteeEmail})
              </p>
            </div>
            <span className="rounded-full border border-[#2C2F33]/14 bg-[#F4EFE8] px-3 py-1 text-xs font-semibold text-[#121417]">
              Requested {formatRequestedDate(row.booking.createdAt)}
            </span>
          </div>

          <BookingMetaRow row={row} />

          {row.booking.message && (
            <div className="rounded-[1.2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-3 text-sm text-[#2C2F33]/80">
              <p className="text-[11px] uppercase tracking-[0.1em] text-[#2C2F33]/58">Rentee note</p>
              <p className="mt-1">{row.booking.message}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onApprove}
              disabled={isMutating}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
            >
              {isMutating ? 'Updating...' : 'Approve'}
            </button>
            <button
              type="button"
              onClick={onReject}
              disabled={isMutating}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
            >
              Reject
            </button>
            <button
              type="button"
              onClick={onMessage}
              disabled={isMutating}
              className="inline-flex min-h-11 items-center justify-center gap-1 rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
            >
              <MessageCircle className="size-4" />
              Message rentee
            </button>
            {row.unreadCount > 0 && (
              <span className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-full border border-[#D85C2F]/32 bg-[#D85C2F]/16 px-2 text-xs font-semibold text-[#D85C2F]">
                {row.unreadCount} unread
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function ApprovedBookingCard({
  row,
  onComplete,
  onCancel,
  onMessage,
  isMutating,
}: {
  row: BookingCardView;
  onComplete: () => void;
  onCancel: () => void;
  onMessage: () => void;
  isMutating: boolean;
}) {
  return (
    <article className="booking-card-reveal overflow-hidden rounded-[2rem] border border-[#2C2F33]/12 bg-white shadow-[0_20px_48px_rgba(18,20,23,0.11)]">
      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-5">
        <div className="relative h-48 overflow-hidden rounded-[1.6rem] sm:h-52 lg:h-full">
          <img
            src={row.carImage}
            alt={row.carTitle}
            loading="lazy"
            className="h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.src = FALLBACK_IMAGES[0];
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#121417]/54 via-[#121417]/10 to-transparent" />
          <span className="absolute left-3 top-3 rounded-full border border-[#D85C2F]/34 bg-[#D85C2F]/18 px-3 py-1 text-[11px] font-semibold text-[#D85C2F]">
            Approved
          </span>
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold leading-tight text-[#121417]">{row.carTitle}</h2>
              <p className="mt-1 text-sm text-[#2C2F33]/74">
                Confirmed with {row.booking.renteeName}
              </p>
            </div>
            <span className="rounded-full border border-[#D85C2F]/32 bg-[#D85C2F]/14 px-3 py-1 text-xs font-semibold text-[#D85C2F]">
              {startsInLabel(row.booking.startDate)}
            </span>
          </div>

          <BookingMetaRow row={row} />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onComplete}
              disabled={isMutating}
              className="inline-flex min-h-11 items-center justify-center gap-1 rounded-full border border-emerald-600/24 bg-emerald-50 px-5 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-600 hover:text-white disabled:opacity-50"
            >
              <CheckCircle2 className="size-4" />
              Mark Complete
            </button>
            <button
              type="button"
              onClick={onCancel}
              disabled={isMutating}
              className="inline-flex min-h-11 items-center justify-center gap-1 rounded-full border border-red-500/24 bg-red-50 px-5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-600 hover:text-white disabled:opacity-50"
            >
              <XCircle className="size-4" />
              Cancel
            </button>
            <button
              type="button"
              onClick={onMessage}
              className="inline-flex min-h-11 items-center justify-center gap-1 rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
            >
              <MessageCircle className="size-4" />
              Messages
            </button>
            <span className="inline-flex items-center rounded-full border border-[#2C2F33]/14 bg-[#F4EFE8] px-3 py-1 text-xs font-semibold text-[#121417]">
              Last updated {formatRequestedDate(row.booking.updatedAt)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

function TimelineGroup({ title, rows }: { title: string; rows: BookingCardView[] }) {
  if (!rows.length) return null;

  return (
    <section className="bookings-reveal">
      <h3 className="mb-4 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/62">{title}</h3>
      <div className="space-y-4 border-l border-[#2C2F33]/12 pl-5">
        {rows.map((row) => (
          <HistoryBookingCard key={row.booking.id} row={row} />
        ))}
      </div>
    </section>
  );
}

function HistoryBookingCard({ row }: { row: BookingCardView }) {
  return (
    <article className="booking-card-reveal relative overflow-hidden rounded-[1.8rem] border border-[#2C2F33]/12 bg-white p-4 shadow-[0_14px_32px_rgba(18,20,23,0.08)] sm:p-5">
      <span className="absolute -left-[1.45rem] top-8 inline-flex h-3 w-3 rounded-full bg-[#D85C2F]" />
      <div className="grid gap-4 sm:grid-cols-[120px_minmax(0,1fr)]">
        <div className="h-24 overflow-hidden rounded-[1.2rem] sm:h-28">
          <img
            src={row.carImage}
            alt={row.carTitle}
            loading="lazy"
            className="h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.src = FALLBACK_IMAGES[0];
            }}
          />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-lg font-semibold text-[#121417]">{row.carTitle}</h4>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusChipClass(
                row.booking.status
              )}`}
            >
              {statusLabel(row.booking.status)}
            </span>
          </div>
          <p className="text-sm text-[#2C2F33]/74">
            {row.booking.renteeName} · {formatDateRange(row.booking.startDate, row.booking.endDate)}
          </p>
          <p className="text-xs text-[#2C2F33]/62">Updated {formatRequestedDate(row.booking.updatedAt)}</p>
        </div>
      </div>
    </article>
  );
}

function BookingSkeleton() {
  return (
    <article className="overflow-hidden rounded-[2rem] border border-[#2C2F33]/12 bg-white shadow-[0_20px_48px_rgba(18,20,23,0.08)]">
      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-5">
        <div className="h-48 animate-pulse rounded-[1.6rem] bg-[#2C2F33]/10 sm:h-52" />
        <div className="space-y-3">
          <div className="h-7 w-56 animate-pulse rounded-full bg-[#2C2F33]/10" />
          <div className="h-4 w-44 animate-pulse rounded-full bg-[#2C2F33]/10" />
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-8 animate-pulse rounded-full bg-[#2C2F33]/10" />
            ))}
          </div>
          <div className="h-10 w-full animate-pulse rounded-[1rem] bg-[#2C2F33]/10" />
          <div className="flex gap-2">
            <div className="h-11 w-28 animate-pulse rounded-full bg-[#2C2F33]/10" />
            <div className="h-11 w-28 animate-pulse rounded-full bg-[#2C2F33]/10" />
            <div className="h-11 w-36 animate-pulse rounded-full bg-[#2C2F33]/10" />
          </div>
        </div>
      </div>
    </article>
  );
}

