import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, SyntheticEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { fetchMe } from '../services/profileService';
import { useQuery } from '@tanstack/react-query';
import type { DateRange } from 'react-day-picker';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Car,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Fuel,
  Gauge,
  Heart,
  MapPin,
  MessageCircle,
  Route,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { gsap } from 'gsap';
import { toast } from 'sonner';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../components/ui/accordion';
import { Calendar as AvailabilityCalendar } from '../components/ui/calendar';
import { useAuth } from '../context/authShared';
import {
  BookingServiceError,
  createBookingRequest,
} from '../services/bookingService';
import {
  buildCreateConversationPayloadForCarOwner,
  buildSendConversationMessagePayloadForParticipant,
  fetchConversationMessages,
  fetchConversations,
  getOrCreateConversation,
  MessagingServiceError,
  sendConversationMessage,
  type MessagingParticipantContext,
} from '../services/messagingService';
import { buildInboxPath } from '../services/messagingNavigation';
import type { CargoPreset } from '../types';
import { CARGO_CONFIDENCE_TEXT, cargoPresetLabel, evaluateCargoFit } from '../utils/cargoFit';
import {
  deriveInventoryTraits,
  fetchInventoryCarDetail,
  getFallbackImage,
  type InventoryDetail,
  type DriverMode,
  type TravelZone,
  zoneRank,
} from '../services/carInventoryService';
import {
  fetchOwnerListingDetail,
  updateOwnerListing,
} from '../services/listingService';
import { readAuthToken } from '../services/authStorage';
import type { Car as CarType } from '../types';
import {
  dateOnlyFromCalendarDate,
  dateOnlyToCalendarDate,
  daysBetweenDateOnly,
  formatDateOnly,
} from '../utils/dateOnly';

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

const FALLBACK_OWNER_AVATAR = 'RS';
type TripContext = {
  city?: string;
  from?: string;
  to?: string;
  driverMode: DriverMode;
  travelZone?: TravelZone;
  cargoPreset?: CargoPreset;
  minCargoVolumeL?: number;
  requiresSeatsFoldFlat?: boolean;
  dailyKmEstimate?: number;
  totalKmEstimate?: number;
};


function normalizeDriverMode(value: string | null): DriverMode {
  if (!value) return 'without';
  if (value === 'with' || value === 'with_driver') return 'with';
  return 'without';
}

function normalizeTravelZone(value: string | null): TravelZone | undefined {
  if (!value) return undefined;
  if (value === 'city' || value === 'within_city') return 'city';
  if (value === 'province' || value === 'within_province') return 'province';
  if (value === 'canada' || value === 'cross_province' || value === 'cross-province') return 'canada';
  if (value === 'unsure' || value === 'not_sure') return 'unsure';
  return undefined;
}

function normalizeCargoPreset(value: string | null): CargoPreset | undefined {
  if (value === 'carry_on_2' || value === 'suitcase_large_3' || value === 'stroller') return value;
  return undefined;
}

function parsePositiveInt(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return undefined;
  return parsed;
}

function toDateFromInput(value?: string): Date | undefined {
  if (!value) return undefined;
  return dateOnlyToCalendarDate(value);
}

function toInputDate(value: Date): string {
  return dateOnlyFromCalendarDate(value);
}

function startOfLocalDay(value: Date): Date {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
}

function formatDate(value?: string): string {
  if (!value) return 'Flexible';
  try {
    return formatDateOnly(value);
  } catch {
    return 'Flexible';
  }
}

function formatDateRange(from?: string, to?: string): string {
  if (!from && !to) return 'Dates not selected';
  return `${formatDate(from)} - ${formatDate(to)}`;
}

function dayDifference(from?: string, to?: string): number {
  if (!from || !to) return 0;
  const days = daysBetweenDateOnly(from, to);
  return days > 0 ? days : 0;
}

function hash(value: string): number {
  let out = 0;
  for (let i = 0; i < value.length; i += 1) {
    out = (out * 31 + value.charCodeAt(i)) % 100000;
  }
  return Math.abs(out);
}

function buildTripContext(params: URLSearchParams): TripContext {
  return {
    city: params.get('city')?.trim() || params.get('pickup')?.trim() || undefined,
    from: params.get('from') || undefined,
    to: params.get('to') || undefined,
    driverMode: normalizeDriverMode(params.get('driver')),
    travelZone: normalizeTravelZone(params.get('zone')),
    cargoPreset: normalizeCargoPreset(params.get('cargoPreset')),
    minCargoVolumeL: parsePositiveInt(params.get('minCargoL')),
    requiresSeatsFoldFlat: params.get('seatsFlat') === '1',
    dailyKmEstimate: parsePositiveInt(params.get('dailyKm')),
    totalKmEstimate: parsePositiveInt(params.get('totalKm')),
  };
}

function travelZoneLabel(zone?: TravelZone): string {
  if (zone === 'city') return 'Within city';
  if (zone === 'province') return 'Within province';
  if (zone === 'canada') return 'Cross-province';
  if (zone === 'unsure') return 'Not sure yet';
  return 'Zone not set';
}

function supportedZoneLabel(zone: Exclude<TravelZone, 'unsure'>): string {
  if (zone === 'city') return 'Within city';
  if (zone === 'province') return 'Within province';
  return 'Cross-province';
}

function seededDistanceKm(carId: string, pickup?: string): number {
  const seed = hash(`${carId}_${pickup || 'calgary'}`);
  const distance = 1 + (seed % 70) / 10;
  return Number(distance.toFixed(1));
}

function ownerFirstName(name?: string | null): string {
  if (!name) return 'Owner';
  return name.split(' ').filter(Boolean)[0] || 'Owner';
}

function ownerInitials(name?: string | null): string {
  if (!name) return FALLBACK_OWNER_AVATAR;
  const parts = name.split(' ').filter(Boolean).slice(0, 2);
  if (!parts.length) return FALLBACK_OWNER_AVATAR;
  return parts.map((part) => part[0].toUpperCase()).join('');
}

function ownerDriverOptionLabel(driverOption?: CarType['driverOption'], driverAvailable = false): string {
  if (driverOption === 'both') return 'With or without driver';
  if (driverOption === 'with') return 'With driver only';
  if (driverOption === 'without') return 'Self-drive only';
  return driverAvailable ? 'Driver available' : 'Self-drive only';
}

function formatMetaDate(value?: string): string {
  if (!value) return 'Date unavailable';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(parsed);
}

function buildOpeningMessage(car: CarType, from?: string, to?: string): string {
  const dateCopy = from && to ? ` for ${formatDateRange(from, to)}` : '';
  return `Hi ${ownerFirstName(car.ownerName)}, I am interested in your ${car.make} ${car.model}${dateCopy}.`;
}

function taxRound(value: number): number {
  return Math.round(value * 100) / 100;
}

function buildFallbackInventoryDetail(car: CarType): InventoryDetail {
  return {
    car,
    owner: {
      id: car.ownerId,
      name: car.ownerName,
    },
    traits: deriveInventoryTraits(car),
    cargoPresets: [],
    bookedDateRanges: [],
  };
}

export function CarDetails() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const calendarRef = useRef<HTMLDivElement | null>(null);
  const heroImageFallbackAttemptRef = useRef(0);
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const [isLoading, setIsLoading] = useState(true);
  const [inventoryDetail, setInventoryDetail] = useState<InventoryDetail | null>(null);
  const [car, setCar] = useState<CarType | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [bookingNote, setBookingNote] = useState('');
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [calendarMonths, setCalendarMonths] = useState(1);
  const [isOwnerAvailabilityMinimized, setIsOwnerAvailabilityMinimized] = useState(false);

  const tripContext = useMemo(() => buildTripContext(searchParams), [searchParams]);
  const queryString = searchParams.toString();
  const isOwnerRoute = location.pathname.startsWith('/renter/');
  const messagingParticipantContext = useMemo<MessagingParticipantContext | null>(() => {
    if (!user) {
      return null;
    }

    return {
      currentUserId: user.id,
      currentUserName: user.name,
      activeRole: isOwnerRoute ? 'renter' : 'rentee',
    };
  }, [isOwnerRoute, user]);
  const renterBackHref = queryString ? `/rentee/search?${queryString}` : '/rentee/search';
  const backToSearchHref = isOwnerRoute ? '/renter/listings' : renterBackHref;
  const editTripHref = queryString ? `/rentee/trip-details?${queryString}` : '/rentee/trip-details';

  const loadCarDetail = useCallback(
    async (carId: string, signal?: AbortSignal): Promise<InventoryDetail | null> => {
      try {
        if (isOwnerRoute) {
          const ownerPreviewCar = await fetchOwnerListingDetail(carId);
          if (signal?.aborted) return null;

          const ownerDetail = buildFallbackInventoryDetail(ownerPreviewCar);
          setInventoryDetail(ownerDetail);
          setCar(ownerPreviewCar);
          return ownerDetail;
        }

        const detail = await fetchInventoryCarDetail(carId, { signal });
        if (signal?.aborted) return null;
        setInventoryDetail(detail);
        setCar(detail.car);
        return detail;
      } catch {
        if (signal?.aborted) return null;

        setInventoryDetail(null);
        setCar(null);
        return null;
      }
    },
    [isOwnerRoute],
  );

  useEffect(() => {
    let mounted = true;
    const abortController = new AbortController();
    Promise.resolve().then(() => {
      if (mounted) {
        setIsLoading(true);
      }
    });
    const timer = window.setTimeout(async () => {
      if (!mounted) return;
      if (!id) {
        setInventoryDetail(null);
        setCar(null);
        setIsLoading(false);
        return;
      }

      try {
        await loadCarDetail(id, abortController.signal);
      } finally {
        if (mounted && !abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 260);
    return () => {
      mounted = false;
      abortController.abort();
      window.clearTimeout(timer);
    };
  }, [id, loadCarDetail]);

  useEffect(() => {
    Promise.resolve().then(() => {
      setFromDate(tripContext.from || '');
      setToDate(tripContext.to || '');
    });
  }, [tripContext.from, tripContext.to]);


  useEffect(() => {
    Promise.resolve().then(() => setActiveImageIndex(0));
  }, [car?.id]);

  useEffect(() => {
    Promise.resolve().then(() => setIsOwnerAvailabilityMinimized(false));
  }, [car?.id, isOwnerRoute]);

  useEffect(() => {
    const updateMonths = () => {
      const width = window.innerWidth;
      if (width >= 1280) {
        setCalendarMonths(3);
      } else if (width >= 860) {
        setCalendarMonths(2);
      } else {
        setCalendarMonths(1);
      }
    };

    updateMonths();
    window.addEventListener('resize', updateMonths);
    return () => window.removeEventListener('resize', updateMonths);
  }, []);

  const traits = useMemo(
    () => inventoryDetail?.traits ?? (car ? deriveInventoryTraits(car) : null),
    [car, inventoryDetail],
  );
  const bookedDateRanges = useMemo(
    () => inventoryDetail?.bookedDateRanges ?? [],
    [inventoryDetail],
  );

  const galleryImages = useMemo(() => {
    if (!car) return [getFallbackImage(0)];

    const assigned = (car.imageUrls?.length ? car.imageUrls : [car.imageUrl]).filter(Boolean) as string[];
    if (!assigned.length) return [getFallbackImage(0)];

    return Array.from(new Set(assigned));
  }, [car]);
  const hasMultipleImages = galleryImages.length > 1;

  useEffect(() => {
    if (activeImageIndex > galleryImages.length - 1) {
      Promise.resolve().then(() => setActiveImageIndex(0));
    }
  }, [activeImageIndex, galleryImages.length]);

  useEffect(() => {
    heroImageFallbackAttemptRef.current = 0;
  }, [car?.id, activeImageIndex]);

  const selectedRange = useMemo<DateRange | undefined>(() => {
    const from = toDateFromInput(fromDate);
    const to = toDateFromInput(toDate);
    if (!from && !to) return undefined;
    return { from, to };
  }, [fromDate, toDate]);
  const disabledCalendarDate = useCallback(
    (date: Date) => {
      const day = startOfLocalDay(date).getTime();
      const today = startOfLocalDay(new Date()).getTime();

      if (day < today) return true;

      return bookedDateRanges.some((range) => {
        const rangeStartDate = dateOnlyToCalendarDate(range.startDate);
        const rangeEndDate = dateOnlyToCalendarDate(range.endDate);
        if (!rangeStartDate || !rangeEndDate) return false;
        const rangeStart = startOfLocalDay(rangeStartDate).getTime();
        const rangeEnd = startOfLocalDay(rangeEndDate).getTime();
        return day >= rangeStart && day < rangeEnd;
      });
    },
    [bookedDateRanges],
  );

  // [STUDENT FEATURE] Fetch user profile to check student verification status
  const rentalDays = useMemo(() => dayDifference(fromDate, toDate), [fromDate, toDate]);
  const { data: myProfile } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => fetchMe(user?.id ?? ''),
    enabled: !!user,
  });
  const isStudent = myProfile?.verification.studentVerified ?? false;
  const STUDENT_DISCOUNT = 0.20; // 20% discount
  const originalPrice = useMemo(
    () => (car ? car.pricePerDay * rentalDays : 0),
    [car, rentalDays]
  );
  const basePrice = useMemo(
    () => (isStudent ? originalPrice * (1 - STUDENT_DISCOUNT) : originalPrice),
    [originalPrice, isStudent]
  );

  const driverFee = useMemo(() => {
    if (!traits || tripContext.driverMode !== 'with' || !traits.driverAvailable || rentalDays <= 0) return 0;
    return rentalDays * 24;
  }, [rentalDays, traits, tripContext.driverMode]);

  const overKmFee = useMemo(() => {
    if (!traits || !tripContext.dailyKmEstimate || rentalDays <= 0) return 0;
    const over = Math.max(0, tripContext.dailyKmEstimate - traits.includedKmPerDay);
    return taxRound(over * rentalDays * 0.12);
  }, [rentalDays, traits, tripContext.dailyKmEstimate]);

  const subTotal = useMemo(() => basePrice + driverFee + overKmFee, [basePrice, driverFee, overKmFee]);
  const estimatedTaxes = useMemo(() => taxRound(subTotal * 0.08), [subTotal]);
  const totalEstimate = useMemo(() => taxRound(subTotal + estimatedTaxes), [subTotal, estimatedTaxes]);

  const distanceKm = useMemo(() => {
    if (!car) return 0;
    return seededDistanceKm(car.id, tripContext.city || car.city);
  }, [car, tripContext.city]);

  const zoneCompatible = useMemo(() => {
    if (!traits) return true;
    if (!tripContext.travelZone || tripContext.travelZone === 'unsure') return true;
    return zoneRank(traits.maxTravelZone) >= zoneRank(tripContext.travelZone);
  }, [traits, tripContext.travelZone]);

  const driverCompatible = useMemo(() => {
    if (!traits) return true;
    if (tripContext.driverMode === 'with') return traits.driverAvailable;
    return true;
  }, [traits, tripContext.driverMode]);

  const kmCompatible = useMemo(() => {
    if (!traits || !tripContext.dailyKmEstimate) return true;
    return tripContext.dailyKmEstimate <= traits.includedKmPerDay;
  }, [traits, tripContext.dailyKmEstimate]);

  const cargoFiltersActive = Boolean(
    tripContext.cargoPreset || tripContext.minCargoVolumeL || tripContext.requiresSeatsFoldFlat
  );
  const cargoFit = useMemo(() => {
    if (!car) return null;
    return evaluateCargoFit(car, {
      cargoPreset: tripContext.cargoPreset,
      minCargoVolumeL: tripContext.minCargoVolumeL,
      requiresSeatsFoldFlat: tripContext.requiresSeatsFoldFlat,
    });
  }, [car, tripContext.cargoPreset, tripContext.minCargoVolumeL, tripContext.requiresSeatsFoldFlat]);
  const cargoCompatible = !cargoFiltersActive || cargoFit?.status === 'match';
  const cargoHardMismatch = cargoFiltersActive && cargoFit?.status === 'no_match';

  const hardConflict = !!tripContext.travelZone && tripContext.travelZone !== 'unsure' && !zoneCompatible;

  const requestState = useMemo(() => {
    if (!car) {
      return { label: 'Unavailable', disabled: true, helper: 'Listing is unavailable right now.' };
    }

    if (!user) {
      return { label: 'Log in to request booking', disabled: false, helper: 'Sign in as a rentee to send a request.' };
    }

    if (car.ownerId === user.id) {
      return { label: 'This is your listing', disabled: true, helper: 'You cannot request your own listing.' };
    }

    if (hardConflict) {
      return { label: 'Adjust trip details', disabled: true, helper: 'This trip zone does not match this listing policy.' };
    }

    if (!fromDate || !toDate || rentalDays <= 0) {
      return { label: 'Select dates to request', disabled: false, helper: 'Pick your dates and send an owner approval request.' };
    }

    return { label: 'Request Booking', disabled: false, helper: 'Your request goes to the owner for approval.' };
  }, [car, fromDate, hardConflict, rentalDays, toDate, user]);
  const requestActionLabel = isSubmittingBooking ? 'Sending request...' : requestState.label;

  const reviews = useMemo(() => inventoryDetail?.reviews ?? [], [inventoryDetail]);

  useEffect(() => {
    if (isLoading || !car) return;

    const ctx = gsap.context(() => {
      gsap.from('.details-reveal', {
        y: 24,
        duration: 0.75,
        stagger: 0.08,
        ease: 'power3.out',
      });

      gsap.set('.gallery-settle', { clearProps: 'opacity,transform' });
      gsap.from('.gallery-settle', {
        scale: 1.015,
        duration: 0.82,
        ease: 'power3.out',
      });

      gsap.from('.compatibility-row', {
        x: -16,
        duration: 0.52,
        stagger: 0.07,
        ease: 'power2.out',
        delay: 0.22,
      });
    }, pageRef);

    return () => ctx.revert();
  }, [car, isLoading]);

  const onShare = async () => {
    if (!car) return;

    const url = window.location.href;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: `${car.year} ${car.make} ${car.model}`,
          text: `Check out this listing on Roadeo`,
          url,
        });
        return;
      }

      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied to clipboard.');
      }
    } catch {
      toast.error('Unable to share this listing right now.');
    }
  };

  const onMessageOwner = async () => {
    if (!car) return;
    const safeOwnerName = car.ownerName?.trim() || 'Roadeo Owner';

    if (!user) {
      navigate('/login?mode=rent');
      return;
    }

    if (car.ownerId === user.id) {
      toast.error('This is your own listing.');
      return;
    }

    if (!messagingParticipantContext || !readAuthToken()) {
      toast.error('Sign in again to message this owner.');
      return;
    }

    try {
      const conversation = await getOrCreateConversation(
        buildCreateConversationPayloadForCarOwner(car, user.id),
      );
      const threadResult = await fetchConversationMessages(conversation.id, {
        limit: 1,
        offset: 0,
      });

      if (threadResult.messages.length === 0) {
        await sendConversationMessage(
          buildSendConversationMessagePayloadForParticipant(
            conversation.id,
            messagingParticipantContext,
            car.ownerId,
            safeOwnerName,
            bookingNote.trim() || buildOpeningMessage(car, fromDate, toDate),
            {
              carId: car.id,
            },
          ),
        );
      }

      navigate(buildInboxPath('rentee', conversation.id, { carId: car.id }));
      toast.success(`Opening chat with ${ownerFirstName(safeOwnerName)}.`);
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
  };

  const onRequestBooking = async () => {
    if (!car) return;

    if (!user) {
      navigate('/login?mode=rent');
      return;
    }

    if (car.ownerId === user.id) {
      toast.error('You cannot request your own listing.');
      return;
    }

    if (hardConflict) {
      toast.error('This listing may not fit your travel zone. Adjust trip details first.');
      return;
    }

    if (!fromDate || !toDate || rentalDays <= 0) {
      toast.error('Select valid dates before requesting this booking.');
      calendarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const message = bookingNote.trim() || undefined;
    const bookingAuthToken = readAuthToken();

    setIsSubmittingBooking(true);

    try {
      if (!bookingAuthToken) {
        toast.error('Your session has expired. Sign in again before requesting a booking.');
        navigate('/login?mode=rent');
        return;
      }

      await createBookingRequest(
        {
          carId: car.id,
          startDate: fromDate,
          endDate: toDate,
          message,
        },
        {
          token: bookingAuthToken,
        },
      );

      await loadCarDetail(car.id);
      toast.success('Booking request sent. Waiting for owner approval.');
      navigate('/rentee/trips?tab=pending');
    } catch (error) {
      if (error instanceof BookingServiceError) {
        if (error.code === 'DATE_CONFLICT') {
          toast.error('These dates are no longer available. Please choose a different range.');
        } else if (error.code === 'FORBIDDEN') {
          toast.error('You cannot request this listing with the current account.');
        } else if (error.code === 'VALIDATION_ERROR') {
          toast.error(error.message || 'Please review your booking dates and try again.');
        } else if (error.status === 401) {
          toast.error('Your session has expired. Sign in again before requesting a booking.');
          navigate('/login?mode=rent');
        } else {
          toast.error(error.message || 'Could not send booking request right now.');
        }
      } else {
        toast.error('Could not send booking request right now.');
      }
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const onCalendarSelect = (range: DateRange | undefined) => {
    setFromDate(range?.from ? toInputDate(range.from) : '');
    setToDate(range?.to ? toInputDate(range.to) : '');
  };

  const goToNextImage = () => {
    if (!hasMultipleImages) return;
    setActiveImageIndex((prev) => (prev + 1) % galleryImages.length);
  };

  const goToPrevImage = () => {
    if (!hasMultipleImages) return;
    setActiveImageIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
  };

  const onHeroImageError = (event: SyntheticEvent<HTMLImageElement>) => {
    const target = event.currentTarget;
    const nextAttempt = heroImageFallbackAttemptRef.current + 1;
    heroImageFallbackAttemptRef.current = nextAttempt;

    if (nextAttempt <= 6) {
      target.src = getFallbackImage(activeImageIndex + nextAttempt);
      return;
    }

    // Final safe fallback to avoid a blank hero if external CDNs fail.
    target.onerror = null;
    target.src = getFallbackImage(0);
  };

  if (isLoading) {
    return <CarDetailsSkeleton />;
  }

  if (!car || !traits) {
    return (
      <section className="min-h-screen bg-[#F4EFE8] px-4 py-24 text-[#121417] sm:px-6">
        <div className="mx-auto w-[min(100%,880px)] rounded-[2.2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-10 text-center shadow-[0_18px_44px_rgba(18,20,23,0.08)]">
          <h1 className="text-3xl font-semibold">Car not found</h1>
          <p className="mt-3 text-sm text-[#2C2F33]/74">
            This listing may have been removed or is no longer available.
          </p>
          <Link
            to={backToSearchHref}
            className="mt-7 inline-flex items-center gap-2 rounded-full border border-[#121417] bg-[#121417] px-6 py-2.5 text-sm font-semibold text-[#F4EFE8] transition-colors hover:border-[#D85C2F] hover:bg-[#D85C2F]"
          >
            <ArrowLeft className="size-4" />
            Back to Search
          </Link>
        </div>
      </section>
    );
  }

  const ownerDisplayName =
    inventoryDetail?.owner.name?.trim() ||
    car.ownerName?.trim() ||
    'Roadeo Owner';
  const ownerName = ownerFirstName(ownerDisplayName);
  const cityName = car.city?.trim() || 'Calgary';
  const cityLabel = `${cityName}, AB`;
  const pickupLocation = car.location?.trim() || cityName;
  const isOwnListing = Boolean(user && car.ownerId === user.id);
  const ownerDetailsMode = isOwnerRoute || isOwnListing;
  const detailBackHref = ownerDetailsMode ? '/renter/listings' : backToSearchHref;
  const ownerEditHref = `/renter/listings/edit/${car.id}`;
  const ownerInboxHref = buildInboxPath('renter');
  const ownerStatusLabel =
    car.adminStatus === 'review'
      ? 'In Review'
      : car.adminStatus === 'hidden'
        ? 'Hidden'
        : car.available
          ? 'Published'
          : 'Paused';
  const ownerDriverLabel = ownerDriverOptionLabel(car.driverOption, traits.driverAvailable);
  const ownerVisibilityNote =
    car.adminStatus === 'review'
      ? car.adminStatusReason || 'Your listing is waiting for admin review before renters can discover it.'
      : car.adminStatus === 'hidden'
        ? car.adminStatusReason || 'This listing is hidden from renter discovery until an admin clears it.'
        : car.available
          ? 'Your listing is live and visible to rentees right now.'
          : 'This listing is paused and hidden from new requests.';
  const featureList =
    Array.isArray(car.features) && car.features.length > 0
      ? car.features
      : ['Bluetooth', 'Air Conditioning'];
  const descriptionCopy =
    typeof car.description === 'string' && car.description.trim().length > 0
      ? car.description
      : 'Owner-provided listing details will appear here.';

  const onOpenOwnerInbox = async () => {
    if (!car) return;

    if (!user) {
      navigate('/login?mode=list');
      return;
    }

    if (!messagingParticipantContext || !readAuthToken()) {
      toast.error('Sign in again to open owner messages.');
      return;
    }

    try {
      const conversations = await fetchConversations({
        participantContext: messagingParticipantContext,
      });
      const matchingConversation = conversations.find(
        (conversation) => conversation.carId === car.id,
      );

      if (matchingConversation) {
        navigate(buildInboxPath('renter', matchingConversation.id, { carId: car.id }));
        return;
      }

      navigate(ownerInboxHref);
    } catch (error) {
      if (error instanceof MessagingServiceError && error.status === 401) {
        toast.error('Sign in again to open owner messages.');
        return;
      }

      toast.error('Could not open owner messages right now.');
    }
  };

  const onToggleListingAvailability = async () => {
    if (!car) return;

    try {
      const updatedCar = await updateOwnerListing(car.id, { available: !car.available });
      setCar(updatedCar);
      setInventoryDetail((current) =>
        current ? { ...current, car: updatedCar } : buildFallbackInventoryDetail(updatedCar)
      );
      toast.success(updatedCar.available ? 'Listing published.' : 'Listing paused.');
    } catch {
      toast.error('Could not update listing visibility right now.');
    }
  };

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] pb-36 text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div
        className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply"
        style={{ backgroundImage: NOISE_TEXTURE }}
      />

      <div className="relative z-20 mx-auto w-[min(100%,1240px)] px-4 pb-10 pt-6 sm:px-6 sm:pt-8">
        <section className="details-reveal gallery-settle relative overflow-hidden rounded-[2.4rem] border border-[#2C2F33]/12 bg-white shadow-[0_20px_48px_rgba(18,20,23,0.16)]">
          <img
            src={galleryImages[activeImageIndex]}
            alt={`${car.make} ${car.model}`}
            loading="eager"
            fetchPriority="high"
            className="h-[52vh] w-full object-cover sm:h-[62vh]"
            onError={onHeroImageError}
          />

          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 sm:p-6">
            <Link
              to={detailBackHref}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-white/28 bg-black/28 px-4 text-sm font-semibold text-[#F4EFE8] backdrop-blur"
            >
              <ArrowLeft className="size-4" />
              Back
            </Link>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsSaved((value) => !value)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/26 bg-black/28 text-[#F4EFE8] backdrop-blur transition-colors hover:border-white/46"
                aria-label="Save listing"
              >
                <Heart className={`size-4 ${isSaved ? 'fill-[#D85C2F] text-[#D85C2F]' : ''}`} />
              </button>
              <button
                type="button"
                onClick={onShare}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/26 bg-black/28 text-[#F4EFE8] backdrop-blur transition-colors hover:border-white/46"
                aria-label="Share listing"
              >
                <Share2 className="size-4" />
              </button>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={goToPrevImage}
                disabled={!hasMultipleImages}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/28 text-[#F4EFE8] backdrop-blur ${
                  hasMultipleImages
                    ? 'bg-black/30'
                    : 'cursor-not-allowed bg-black/15 opacity-45'
                }`}
                aria-label="Previous image"
              >
                <ChevronLeft className="size-4" />
              </button>
              {hasMultipleImages ? (
                <div className="flex items-center gap-2">
                  {galleryImages.map((image, index) => (
                    <button
                      key={`${image}_${index}`}
                      type="button"
                      onClick={() => setActiveImageIndex(index)}
                      className={`h-1.5 rounded-full transition-all ${
                        index === activeImageIndex ? 'w-8 bg-[#D85C2F]' : 'w-4 bg-white/50'
                      }`}
                      aria-label={`Go to image ${index + 1}`}
                    />
                  ))}
                </div>
              ) : (
                <span className="rounded-full border border-white/28 bg-black/20 px-3 py-1 text-xs text-[#F4EFE8]/85">
                  1 image
                </span>
              )}
              <button
                type="button"
                onClick={goToNextImage}
                disabled={!hasMultipleImages}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/28 text-[#F4EFE8] backdrop-blur ${
                  hasMultipleImages
                    ? 'bg-black/30'
                    : 'cursor-not-allowed bg-black/15 opacity-45'
                }`}
                aria-label="Next image"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        </section>

        <section className="details-reveal mt-5 rounded-[2.2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-5 shadow-[0_18px_44px_rgba(18,20,23,0.08)] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {ownerDetailsMode ? (
                <>
                  <SummaryChip icon={Car} label="Owner view" />
                  <SummaryChip icon={car.available ? CheckCircle : AlertTriangle} label={ownerStatusLabel} />
                  <SummaryChip icon={MapPin} label={cityName} />
                  <SummaryChip icon={ShieldCheck} label={ownerDriverLabel} />
                  <SummaryChip icon={Gauge} label={`${car.cargoVolumeL}L cargo`} />
                  {car.featuredByAdmin && <SummaryChip icon={Sparkles} label="Featured by Roadeo" />}
                </>
              ) : (
                <>
                  <SummaryChip icon={MapPin} label={tripContext.city || 'Calgary'} />
                  <SummaryChip icon={Calendar} label={formatDateRange(fromDate || tripContext.from, toDate || tripContext.to)} />
                  <SummaryChip icon={Car} label={tripContext.driverMode === 'with' ? 'With driver' : 'Without driver'} />
                  {tripContext.travelZone && <SummaryChip icon={ShieldCheck} label={travelZoneLabel(tripContext.travelZone)} />}
                  {tripContext.cargoPreset && <SummaryChip icon={Gauge} label={cargoPresetLabel(tripContext.cargoPreset)} />}
                  {tripContext.minCargoVolumeL && <SummaryChip icon={Gauge} label={`Cargo >= ${tripContext.minCargoVolumeL}L`} />}
                  {tripContext.requiresSeatsFoldFlat && <SummaryChip icon={Gauge} label="Seats fold flat" />}
                  {tripContext.dailyKmEstimate && <SummaryChip icon={Gauge} label={`${tripContext.dailyKmEstimate} km/day`} />}
                </>
              )}
            </div>
            {ownerDetailsMode ? (
              <Link to={ownerEditHref} className="text-sm font-semibold text-[#D85C2F] transition-colors hover:text-[#121417]">
                Edit listing
              </Link>
            ) : (
              <Link to={editTripHref} className="text-sm font-semibold text-[#D85C2F] transition-colors hover:text-[#121417]">
                Edit trip details
              </Link>
            )}
          </div>
        </section>

        <section className="details-reveal mt-6 rounded-[2.4rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_20px_52px_rgba(18,20,23,0.08)] sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="mb-2 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/64">
                {ownerDetailsMode ? 'Owner preview' : 'Featured listing'}
              </p>
              <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">
                {car.year} {car.make} {car.model}
              </h1>
              <p className="mt-3 inline-flex items-center gap-2 text-sm text-[#2C2F33]/74 sm:text-base">
                <MapPin className="size-4 text-[#D85C2F]" />
                {ownerDetailsMode ? `${cityLabel} · Renter-facing preview` : `${cityLabel} · ${distanceKm} km away`}
              </p>
              <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1.5 text-sm text-[#121417]">
                <Star className="size-4 fill-[#D85C2F] text-[#D85C2F]" />
                {traits.rating.toFixed(1)} rating · {traits.reviewCount} trips
              </div>
            </div>

            <div className="rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] px-5 py-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#2C2F33]/60">Price</p>
              <p className="mt-1 text-3xl font-semibold text-[#121417]">
                ${car.pricePerDay}
                <span className="ml-1 text-base font-medium text-[#2C2F33]/72">/day</span>
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <PolicyBadge label={`${traits.includedKmPerDay} km/day included`} />
            <PolicyBadge label={supportedZoneLabel(traits.maxTravelZone)} />
            <PolicyBadge label={traits.driverAvailable ? 'Driver available' : 'Self-drive only'} />
          </div>

          {ownerDetailsMode ? (
            <>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <Link
                  to={ownerEditHref}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
                >
                  <Settings className="size-4" />
                  Edit listing
                </Link>
                <button
                  type="button"
                  onClick={onOpenOwnerInbox}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#2C2F33]/18 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                >
                  <MessageCircle className="size-4" />
                  Open messages
                </button>
                <button
                  type="button"
                  onClick={onToggleListingAvailability}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#2C2F33]/18 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                >
                  {car.available ? <AlertTriangle className="size-4" /> : <CheckCircle className="size-4" />}
                  {car.available ? 'Pause listing' : 'Publish listing'}
                </button>
              </div>
              <p className="mt-3 text-sm text-[#2C2F33]/70">
                This is your owner preview. Rentees can request or message from this listing, but those renter actions are hidden for you.
              </p>
            </>
          ) : (
            <>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <MagneticActionButton
                  onClick={onRequestBooking}
                  disabled={requestState.disabled || isSubmittingBooking}
                  kind="primary"
                  icon={<Calendar className="size-4" />}
                >
                  {requestActionLabel}
                </MagneticActionButton>
                <MagneticActionButton
                  onClick={onMessageOwner}
                  kind="secondary"
                  icon={<MessageCircle className="size-4" />}
                >
                  Message {ownerName}
                </MagneticActionButton>
              </div>
              <p className="mt-3 text-sm text-[#2C2F33]/70">{requestState.helper}</p>
            </>
          )}
        </section>

        <section className="details-reveal mt-6 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          {ownerDetailsMode ? (
            <>
              <article className="rounded-[2.3rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)] sm:p-7">
                <h2 className="text-2xl font-semibold">Listing snapshot</h2>
                <p className="mt-2 text-sm text-[#2C2F33]/72">A clean preview of the policies and details renters see before they request.</p>

                <div className="mt-5 space-y-3 text-sm">
                  <BreakdownRow label="Status" value={ownerStatusLabel} />
                  <BreakdownRow label="Driver offering" value={ownerDriverLabel} />
                  <BreakdownRow label="Travel support" value={supportedZoneLabel(traits.maxTravelZone)} />
                  <BreakdownRow label="Included distance" value={`${traits.includedKmPerDay} km/day`} />
                  <BreakdownRow label="Cargo volume" value={`${car.cargoVolumeL}L`} />
                  <BreakdownRow label="Created" value={formatMetaDate(car.createdAt)} muted />
                </div>

                <div className="mt-5 rounded-2xl border border-[#2C2F33]/12 bg-[#FFF7EF] px-4 py-3 text-sm text-[#2C2F33]/76">
                  {ownerVisibilityNote}
                </div>
              </article>

              <article className="rounded-[2.3rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)] sm:p-7">
                <h2 className="text-2xl font-semibold">Owner controls</h2>
                <p className="mt-2 text-sm text-[#2C2F33]/72">Manage this listing without leaving the preview.</p>

                <div className="mt-5 space-y-3">
                  <Link
                    to={ownerEditHref}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
                  >
                    <Settings className="size-4" />
                    Edit listing
                  </Link>
                  <button
                    type="button"
                    onClick={onOpenOwnerInbox}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-[#2C2F33]/18 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                  >
                    <MessageCircle className="size-4" />
                    Open messages
                  </button>
                  <button
                    type="button"
                    onClick={onToggleListingAvailability}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-[#2C2F33]/18 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                  >
                    {car.available ? <AlertTriangle className="size-4" /> : <CheckCircle className="size-4" />}
                    {car.available ? 'Pause listing' : 'Publish listing'}
                  </button>
                </div>

                <p className="mt-4 text-sm text-[#2C2F33]/70">
                  Preview your listing exactly as renters see it. Booking and owner-chat actions stay hidden here because this is your own car.
                </p>
              </article>
            </>
          ) : (
            <>
              <article className="rounded-[2.3rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)] sm:p-7">
                <h2 className="text-2xl font-semibold">Does this car fit your trip?</h2>
                <p className="mt-2 text-sm text-[#2C2F33]/72">A quick compatibility view based on your selected trip details.</p>

                <div className="mt-5 space-y-3">
                  <CompatibilityRow
                    ok={zoneCompatible}
                    title="Travel zone"
                    okCopy={
                      tripContext.travelZone && tripContext.travelZone !== 'unsure'
                        ? `${travelZoneLabel(tripContext.travelZone)} is allowed for this listing.`
                        : `This listing supports ${supportedZoneLabel(traits.maxTravelZone).toLowerCase()} travel.`
                    }
                    warnCopy={`${travelZoneLabel(tripContext.travelZone)} is not allowed for this listing.`}
                  />
                  <CompatibilityRow
                    ok={driverCompatible}
                    title="Driver mode"
                    okCopy={
                      tripContext.driverMode === 'with'
                        ? 'With driver is available on this listing.'
                        : 'Self-drive mode is available.'
                    }
                    warnCopy="This listing is currently self-drive only."
                  />
                  <CompatibilityRow
                    ok={kmCompatible}
                    title="Daily distance"
                    okCopy={
                      tripContext.dailyKmEstimate
                        ? `Your estimate fits the ${traits.includedKmPerDay} km/day included distance.`
                        : `This listing includes ${traits.includedKmPerDay} km/day.`
                    }
                    warnCopy="Your daily estimate is above the included distance. Extra km fees may apply."
                  />
                  <CompatibilityRow
                    ok={cargoCompatible}
                    title="Cargo fit"
                    okCopy={
                      cargoFiltersActive
                        ? 'Your selected cargo needs fit this listing.'
                        : `Cargo specs available: ${car.cargoVolumeL}L trunk volume.`
                    }
                    warnCopy={cargoFit?.reasons?.[0] || 'Cargo capacity may not fit your selected luggage needs.'}
                  />
                </div>

                {(hardConflict || !driverCompatible || cargoHardMismatch) && (
                  <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    This car may not fit your selected trip settings. Adjust filters or message the owner before requesting.
                  </div>
                )}

                <Link to={editTripHref} className="mt-4 inline-flex text-sm font-semibold text-[#D85C2F] transition-colors hover:text-[#121417]">
                  Edit trip details
                </Link>
              </article>

              <article className="rounded-[2.3rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)] sm:p-7">
                <h2 className="text-2xl font-semibold">Price estimate</h2>
                <p className="mt-2 text-sm text-[#2C2F33]/72">
                  The saved booking total is the base rental. Driver, distance, and taxes are estimates for planning.
                </p>

                <div className="mt-5 space-y-3 text-sm">
                  {/* [STUDENT FEATURE] Show discount line item only for verified students */}
                  <BreakdownRow label={`Base (${rentalDays || 0} days x $${car.pricePerDay})`} value={`$${originalPrice.toFixed(2)}`} />
                  {isStudent && ( 
                    <BreakdownRow label="Student discount (20%)" value={`-$${(originalPrice * STUDENT_DISCOUNT).toFixed(2)}`} />
                  )}
                  <BreakdownRow label="Saved booking total" value={`$${basePrice.toFixed(2)}`} strong />
                  <div className="my-2 h-px bg-[#2C2F33]/12" />
                  <BreakdownRow
                    label="Optional driver estimate"
                    value={driverFee > 0 ? `$${driverFee.toFixed(2)}` : '$0.00'}
                    muted={tripContext.driverMode !== 'with'}
                  />
                  <BreakdownRow
                    label="Extra distance estimate"
                    value={overKmFee > 0 ? `$${overKmFee.toFixed(2)}` : '$0.00'}
                    muted={overKmFee === 0}
                  />
                  <BreakdownRow label="Tax/fee estimate" value={`$${estimatedTaxes.toFixed(2)}`} muted />
                  <div className="my-2 h-px bg-[#2C2F33]/12" />
                  <BreakdownRow label="Planning estimate" value={`$${totalEstimate.toFixed(2)}`} />
                </div>

                <label className="mt-5 block">
                  <span className="mb-2 block text-xs uppercase tracking-[0.12em] text-[#2C2F33]/62">Note to owner (optional)</span>
                  <textarea
                    value={bookingNote}
                    onChange={(event) => setBookingNote(event.target.value)}
                    placeholder="Share quick trip details for owner approval."
                    rows={3}
                    className="w-full resize-none rounded-2xl border border-[#2C2F33]/14 bg-[#FFF7EF] px-4 py-3 text-sm outline-none transition placeholder:text-[#2C2F33]/46 focus:border-[#D85C2F]/44"
                  />
                </label>
              </article>
            </>
          )}
        </section>

        <section className="details-reveal mt-6 rounded-[2.3rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)] sm:p-7">
          <h2 className="text-2xl font-semibold">Cargo Fit</h2>
          <p className="mt-2 text-sm text-[#2C2F33]/72">{CARGO_CONFIDENCE_TEXT}</p>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <MetricCard icon={<Gauge className="size-4" />} label="Cargo volume" value={`${car.cargoVolumeL}L`} />
            <MetricCard
              icon={<Route className="size-4" />}
              label="Trunk dimensions"
              value={`${car.trunkDepthCm} x ${car.trunkWidthCm} x ${car.trunkHeightCm} cm`}
            />
            <MetricCard icon={<Users className="size-4" />} label="Seats fold flat" value={car.seatsFoldFlat ? 'Yes' : 'No'} />
          </div>

          {cargoFiltersActive && (
            <div
              className={`mt-5 rounded-2xl border px-4 py-3 text-sm ${
                cargoFit?.status === 'match'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : cargoFit?.status === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              <p className="font-semibold">
                {cargoFit?.status === 'match'
                  ? 'Cargo looks compatible with your filters.'
                  : cargoFit?.status === 'warning'
                    ? 'Cargo may be tight for your selected items.'
                    : 'Cargo likely does not match your selected filters.'}
              </p>
              {cargoFit?.reasons?.length ? <p className="mt-1">{cargoFit.reasons[0]}</p> : null}
            </div>
          )}
        </section>

        <section ref={calendarRef} className="details-reveal mt-6 rounded-[2.3rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)] sm:p-7">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-semibold">Availability</h2>
              <p className="text-sm text-[#2C2F33]/72">
                {ownerDetailsMode ? 'Preview the calendar renters use when selecting trip dates.' : 'Select your dates before requesting booking.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <p className="text-sm font-medium text-[#121417]">
                {ownerDetailsMode ? ownerVisibilityNote : formatDateRange(fromDate, toDate)}
              </p>
              {ownerDetailsMode ? (
                <button
                  type="button"
                  onClick={() => setIsOwnerAvailabilityMinimized((current) => !current)}
                  className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-[#FFF7EF] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#121417] transition-colors hover:border-[#D85C2F]/36 hover:bg-[#D85C2F]/10 hover:text-[#D85C2F]"
                >
                  {isOwnerAvailabilityMinimized ? 'Show availability' : 'Minimize availability'}
                </button>
              ) : null}
            </div>
          </div>

          {ownerDetailsMode && isOwnerAvailabilityMinimized ? (
            <div className="mt-4 rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] px-5 py-4 text-sm text-[#2C2F33]/76">
              Availability preview is minimized. Expand it anytime to review the renter-facing calendar without leaving this page.
            </div>
          ) : (
            <div className="mt-4 rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-3">
              {!ownerDetailsMode && bookedDateRanges.length > 0 ? (
                <p className="px-3 pb-3 pt-1 text-xs text-[#2C2F33]/68">
                  Approved bookings are blocked on the calendar and refreshed from backend availability data.
                </p>
              ) : null}
              <AvailabilityCalendar
                mode="range"
                numberOfMonths={calendarMonths}
                pagedNavigation
                selected={ownerDetailsMode ? undefined : selectedRange}
                onSelect={ownerDetailsMode ? undefined : onCalendarSelect}
                disabled={disabledCalendarDate}
                classNames={{
                  months: 'flex flex-col gap-8 md:flex-row md:gap-10 xl:gap-12',
                  month: 'flex flex-col gap-4 rounded-2xl border border-[#2C2F33]/10 bg-white p-4',
                }}
                className="w-full"
              />
            </div>
          )}

          {!ownerDetailsMode && (!fromDate || !toDate) ? (
            <button
              type="button"
              onClick={() => calendarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              className="mt-4 inline-flex rounded-full border border-[#2C2F33]/16 bg-white px-4 py-2 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
            >
              Select dates
            </button>
          ) : null}
        </section>

        <section className="details-reveal mt-6 grid gap-5 lg:grid-cols-[1fr_0.9fr]">
          <article className="rounded-[2.3rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)] sm:p-7">
            <h2 className="mb-3 text-2xl font-semibold">About this car</h2>
            <Accordion type="single" collapsible className="w-full">
              <AccordionItem value="description" className="border-[#2C2F33]/12">
                <AccordionTrigger className="py-4 text-base font-semibold hover:no-underline">Description</AccordionTrigger>
                <AccordionContent className="text-sm text-[#2C2F33]/78">
                  {descriptionCopy}
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="features" className="border-[#2C2F33]/12">
                <AccordionTrigger className="py-4 text-base font-semibold hover:no-underline">Features</AccordionTrigger>
                <AccordionContent>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <MetricCard icon={<Users className="size-4" />} label="Seats" value={`${car.seats}`} />
                    <MetricCard icon={<Settings className="size-4" />} label="Transmission" value={car.transmission} />
                    <MetricCard icon={<Fuel className="size-4" />} label="Fuel" value={car.fuelType} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {featureList.map((feature) => (
                      <span
                        key={feature}
                        className="rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1 text-xs text-[#2C2F33]/80"
                      >
                        {feature}
                      </span>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="rules" className="border-[#2C2F33]/12">
                <AccordionTrigger className="py-4 text-base font-semibold hover:no-underline">Rules & Policies</AccordionTrigger>
                <AccordionContent className="space-y-2 text-sm text-[#2C2F33]/78">
                  <p>- {traits.includedKmPerDay} km/day included.</p>
                  <p>- Travel support: {supportedZoneLabel(traits.maxTravelZone)}.</p>
                  <p>- {traits.driverAvailable ? 'With driver option available.' : 'Self-drive only for this listing.'}</p>
                  <p>- No smoking in the car. Message owner for pet policy.</p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="pickup" className="border-[#2C2F33]/12">
                <AccordionTrigger className="py-4 text-base font-semibold hover:no-underline">Pickup Details</AccordionTrigger>
                <AccordionContent className="text-sm text-[#2C2F33]/78">
                  Pickup is near {pickupLocation}. Exact handoff spot is shared after owner approval.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="cancellation" className="border-[#2C2F33]/12">
                <AccordionTrigger className="py-4 text-base font-semibold hover:no-underline">Cancellation</AccordionTrigger>
                <AccordionContent className="text-sm text-[#2C2F33]/78">
                  Cancellation terms are shown at checkout. Message owner if your timing may change.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </article>

          <div className="space-y-5">
            <article className="details-reveal rounded-[2.3rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)] sm:p-7">
              <h2 className="text-2xl font-semibold">{ownerDetailsMode ? 'Your listing' : 'Meet the owner'}</h2>
              <div className="mt-4 flex items-start gap-4">
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#121417] text-sm font-semibold text-[#F4EFE8]">
                  {ownerInitials(car.ownerName)}
                </div>
                <div>
                  <p className="text-lg font-semibold text-[#121417]">{ownerDetailsMode ? `${car.make} ${car.model}` : ownerName}</p>
                  <p className="mt-1 inline-flex items-center gap-1 text-sm text-[#2C2F33]/74">
                    <CheckCircle className="size-4 text-[#D85C2F]" />
                    {ownerDetailsMode ? 'Renter-facing preview' : 'Verified owner'}
                  </p>
                  <p className="mt-1 text-sm text-[#2C2F33]/74">
                    {ownerDetailsMode ? 'Use this panel to jump into edits or active renter conversations.' : 'Usually replies within 20 minutes.'}
                  </p>
                </div>
              </div>

              {ownerDetailsMode ? (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <Link
                    to={ownerEditHref}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
                  >
                    <Settings className="size-4" />
                    Edit listing
                  </Link>
                  <button
                    type="button"
                    onClick={onOpenOwnerInbox}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#2C2F33]/18 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                  >
                    <MessageCircle className="size-4" />
                    Open messages
                  </button>
                </div>
              ) : (
                <MagneticActionButton
                  onClick={onMessageOwner}
                  kind="secondary"
                  icon={<MessageCircle className="size-4" />}
                  className="mt-5"
                >
                  Message {ownerName}
                </MagneticActionButton>
              )}
            </article>

            <article className="details-reveal rounded-[2.3rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_46px_rgba(18,20,23,0.08)] sm:p-7">
              <div className="mb-4 flex items-center gap-3">
                <h2 className="text-2xl font-semibold">Reviews</h2>
                {(inventoryDetail?.carRatingCount ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF7EF] px-2.5 py-0.5 text-sm font-medium text-[#2C2F33]">
                    <Star className="size-3.5 fill-[#D85C2F] text-[#D85C2F]" />
                    {(inventoryDetail?.carRatingAvg ?? 0).toFixed(1)}
                    <span className="text-[#2C2F33]/60">({inventoryDetail?.carRatingCount})</span>
                  </span>
                )}
              </div>

              {reviews.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#2C2F33]/16 bg-[#FFF7EF]/50 p-6 text-center">
                  <p className="text-sm text-[#2C2F33]/60">No reviews yet for this listing.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {reviews.map((review) => (
                    <div key={review.id} className="rounded-2xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#121417]">{review.reviewerName}</p>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`size-3 ${i < review.rating ? 'fill-[#D85C2F] text-[#D85C2F]' : 'fill-[#2C2F33]/12 text-[#2C2F33]/12'}`}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="text-xs text-[#2C2F33]/50">
                        {new Date(review.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                      {review.comment && (
                        <p className="mt-2 text-sm text-[#2C2F33]/78">{review.comment}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
          </div>
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-4 z-40 px-4 sm:px-6 lg:hidden">
        {ownerDetailsMode ? (
          <div className="mx-auto flex w-[min(100%,960px)] items-center gap-2 rounded-[1.7rem] border border-[#2C2F33]/14 bg-[#F4EFE8]/96 p-2.5 shadow-[0_16px_34px_rgba(18,20,23,0.18)] backdrop-blur-xl">
            <div className="min-w-0 flex-1 px-2">
              <p className="text-sm font-semibold text-[#121417]">
                {ownerStatusLabel} · ${car.pricePerDay}/day
              </p>
              <p className="truncate text-xs text-[#2C2F33]/72">{ownerVisibilityNote}</p>
            </div>
            <Link
              to={ownerEditHref}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
            >
              Edit
            </Link>
            <button
              type="button"
              onClick={onToggleListingAvailability}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/18 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
            >
              {car.available ? 'Pause' : 'Publish'}
            </button>
          </div>
        ) : (
          <div className="mx-auto flex w-[min(100%,960px)] items-center gap-2 rounded-[1.7rem] border border-[#2C2F33]/14 bg-[#F4EFE8]/96 p-2.5 shadow-[0_16px_34px_rgba(18,20,23,0.18)] backdrop-blur-xl">
            <div className="min-w-0 flex-1 px-2">
              <p className="text-sm font-semibold text-[#121417]">${car.pricePerDay}/day</p>
              <p className="truncate text-xs text-[#2C2F33]/72">{formatDateRange(fromDate, toDate)}</p>
            </div>
            <button
              type="button"
              onClick={onMessageOwner}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#2C2F33]/18 bg-white text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
              aria-label="Message owner"
            >
              <MessageCircle className="size-4" />
            </button>
            <button
              type="button"
              onClick={onRequestBooking}
              disabled={requestState.disabled || isSubmittingBooking}
              className={`inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold transition-colors ${
                requestState.disabled || isSubmittingBooking
                  ? 'cursor-not-allowed border border-[#2C2F33]/16 bg-[#2C2F33]/12 text-[#2C2F33]/55'
                  : 'border border-[#D85C2F] bg-[#D85C2F] text-white hover:border-[#121417] hover:bg-[#121417]'
              }`}
            >
              {requestActionLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryChip({
  icon: Icon,
  label,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2C2F33]/12 bg-white px-3 py-1.5 text-xs font-medium text-[#121417]">
      <Icon className="size-3.5 text-[#D85C2F]" />
      {label}
    </span>
  );
}

function PolicyBadge({ label }: { label: string }) {
  return (
    <span className="rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1 text-xs text-[#2C2F33]/82">
      {label}
    </span>
  );
}

function CompatibilityRow({
  ok,
  title,
  okCopy,
  warnCopy,
}: {
  ok: boolean;
  title: string;
  okCopy: string;
  warnCopy: string;
}) {
  return (
    <div className="compatibility-row rounded-2xl border border-[#2C2F33]/12 bg-[#FFF7EF] px-4 py-3">
      <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#121417]">
        {ok ? <CheckCircle className="size-4 text-[#2F8A4C]" /> : <AlertTriangle className="size-4 text-[#B45309]" />}
        {title}
      </p>
      <p className={`mt-1 text-sm ${ok ? 'text-[#2C2F33]/76' : 'text-[#B45309]'}`}>{ok ? okCopy : warnCopy}</p>
    </div>
  );
}

function BreakdownRow({
  label,
  value,
  strong = false,
  muted = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={`text-sm ${muted ? 'text-[#2C2F33]/58' : 'text-[#2C2F33]/78'}`}>{label}</span>
      <span className={`${strong ? 'text-lg font-semibold text-[#121417]' : 'font-medium text-[#121417]'}`}>{value}</span>
    </div>
  );
}

function MetricCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-3">
      <div className="mb-2 inline-flex rounded-xl bg-[#D85C2F]/12 p-2 text-[#D85C2F]">{icon}</div>
      <p className="text-xs uppercase tracking-[0.12em] text-[#2C2F33]/58">{label}</p>
      <p className="mt-1 text-sm capitalize text-[#121417]">{value}</p>
    </div>
  );
}

function MagneticActionButton({
  onClick,
  children,
  icon,
  kind,
  className,
  disabled = false,
}: {
  onClick: () => void;
  children: ReactNode;
  icon: ReactNode;
  kind: 'primary' | 'secondary';
  className?: string;
  disabled?: boolean;
}) {
  const palette =
    kind === 'primary'
      ? 'border border-[#D85C2F] bg-[#D85C2F] text-white hover:border-[#121417] hover:bg-[#121417] hover:text-white'
      : 'border border-[#2C2F33]/18 bg-white text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${className || ''} inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors ${palette} ${
        disabled ? 'cursor-not-allowed border-[#2C2F33]/16 bg-[#2C2F33]/12 text-[#2C2F33]/55' : ''
      }`}
    >
      <span className="inline-flex items-center gap-2">
        {icon}
        {children}
      </span>
    </button>
  );
}

function CarDetailsSkeleton() {
  return (
    <div className="min-h-screen animate-pulse bg-[#F4EFE8] px-4 pb-20 pt-6 sm:px-6 sm:pt-8">
      <div className="mx-auto w-[min(100%,1240px)] space-y-5">
        <div className="h-[56vh] rounded-[2.4rem] border border-[#2C2F33]/10 bg-[#2C2F33]/10" />
        <div className="h-20 rounded-[2rem] border border-[#2C2F33]/10 bg-white/70" />
        <div className="h-72 rounded-[2.2rem] border border-[#2C2F33]/10 bg-white/80" />
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="h-72 rounded-[2.2rem] border border-[#2C2F33]/10 bg-white/80" />
          <div className="h-72 rounded-[2.2rem] border border-[#2C2F33]/10 bg-white/80" />
        </div>
      </div>
    </div>
  );
}
