import { Link, useNavigate, useSearchParams } from 'react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Car,
  ChevronDown,
  Gauge,
  Inbox,
  Map,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  UserCircle2,
  X,
} from 'lucide-react';
import { gsap } from 'gsap';
import { useQuery } from '@tanstack/react-query';
import type { LatLngBoundsExpression } from 'leaflet';
import {
  CircleMarker,
  MapContainer,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useAuth } from '../context/authShared';
import { fetchRenteeBookings } from '../services/bookingService';
import type { CargoPreset } from '../types';
import { CARGO_CONFIDENCE_TEXT, CARGO_PRESET_OPTIONS, cargoPresetLabel } from '../utils/cargoFit';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '../components/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import type {
  CargoAssistantFilters,
  CarTypeFilter,
  DriverMode,
  InventoryFilters,
  InventoryItem,
  SortMode,
  TravelZone,
} from '../services/carInventoryService';
import { fetchCarInventory, interpretCargoAssistantPrompt } from '../services/carInventoryService';
import {
  fetchConversations,
  type MessagingParticipantContext,
} from '../services/messagingService';
import { buildInboxPath } from '../services/messagingNavigation';
import { readAuthToken } from '../services/authStorage';

type FilterSection =
  | 'pickup'
  | 'dates'
  | 'driver'
  | 'zone'
  | 'cargo'
  | 'daily'
  | 'total'
  | 'price'
  | 'type';

type URLFilterState = {
  city?: string;
  from?: string;
  to?: string;
  driverMode?: DriverMode;
  travelZone?: TravelZone;
  cargoPreset?: CargoPreset;
  minCargoVolumeL?: number;
  requiresSeatsFoldFlat?: boolean;
  dailyKmEstimate?: number;
  totalKmEstimate?: number;
  priceMax?: number;
  carType: CarTypeFilter;
  sort: SortMode;
};

type ChipConfig = {
  id: string;
  label: string;
  section: FilterSection;
  onRemove: () => void;
};

type ResultsViewMode = 'list' | 'split' | 'map';

type CargoAssistantChoiceId =
  | 'light_easy'
  | 'carry_on_weekend'
  | 'large_suitcases'
  | 'stroller_baby'
  | 'outdoor_gear'
  | 'boxes_furniture';

type MapPoint = {
  lat: number;
  lng: number;
  label: string;
  approximate: boolean;
};

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

const SORT_OPTIONS: Array<{ value: SortMode; label: string }> = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'price_low', label: 'Price low-high' },
  { value: 'price_high', label: 'Price high-low' },
  { value: 'rating', label: 'Rating' },
];

const ZONE_OPTIONS: Array<{ value: TravelZone; label: string }> = [
  { value: 'city', label: 'Within city' },
  { value: 'province', label: 'Within province' },
  { value: 'canada', label: 'Cross-province' },
  { value: 'unsure', label: 'Not sure yet' },
];

const CAR_TYPE_OPTIONS: Array<{ value: CarTypeFilter; label: string }> = [
  { value: 'all', label: 'All types' },
  { value: 'sedan', label: 'Sedan' },
  { value: 'suv', label: 'SUV' },
  { value: 'luxury', label: 'Luxury' },
];

const FILTER_HOVER_CLASS =
  'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(18,20,23,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D85C2F]/24';

const FILTER_HOVER_SOFT_CLASS =
  'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_22px_rgba(18,20,23,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D85C2F]/24';

const CARGO_ASSISTANT_CHOICES: Array<{
  id: CargoAssistantChoiceId;
  badge: string;
  title: string;
  helper: string;
  prompt: string;
  badgeClass: string;
}> = [
  {
    id: 'light_easy',
    badge: 'LE',
    title: 'Light & Easy',
    helper: 'Backpack or small bag',
    prompt: 'I only need space for a backpack, laptop bag, or one small light bag.',
    badgeClass: 'bg-emerald-100 text-emerald-700',
  },
  {
    id: 'carry_on_weekend',
    badge: '2B',
    title: '2 Carry-ons',
    helper: 'Weekend getaway',
    prompt: 'I need room for two carry-on bags for a weekend trip.',
    badgeClass: 'bg-sky-100 text-sky-700',
  },
  {
    id: 'large_suitcases',
    badge: '3S',
    title: '3 Large Suitcases',
    helper: 'Airport-ready',
    prompt: 'I need space for three large suitcases or airport luggage.',
    badgeClass: 'bg-amber-100 text-amber-700',
  },
  {
    id: 'stroller_baby',
    badge: 'SB',
    title: 'Stroller & Baby',
    helper: 'Family outing',
    prompt: 'I need room for a stroller and baby gear.',
    badgeClass: 'bg-rose-100 text-rose-700',
  },
  {
    id: 'outdoor_gear',
    badge: 'OG',
    title: 'Outdoor Gear',
    helper: 'Camping or sports',
    prompt: 'I need to carry camping gear, sports equipment, or coolers.',
    badgeClass: 'bg-emerald-100 text-emerald-700',
  },
  {
    id: 'boxes_furniture',
    badge: 'BF',
    title: 'Boxes & Furniture',
    helper: 'Move or IKEA run',
    prompt: 'I need to move boxes, flat-pack furniture, or a chair.',
    badgeClass: 'bg-violet-100 text-violet-700',
  },
];

const MAP_CITY_POINTS: Record<string, { lat: number; lng: number }> = {
  calgary: { lat: 51.0447, lng: -114.0719 },
  airdrie: { lat: 51.2917, lng: -114.0144 },
  chestermere: { lat: 51.0380, lng: -113.8225 },
  cochrane: { lat: 51.1894, lng: -114.4687 },
  okotoks: { lat: 50.7250, lng: -113.9750 },
  canmore: { lat: 51.0890, lng: -115.3590 },
  banff: { lat: 51.1784, lng: -115.5708 },
  edmonton: { lat: 53.5461, lng: -113.4938 },
  red_deer: { lat: 52.2681, lng: -113.8112 },
  lethbridge: { lat: 49.6956, lng: -112.8451 },
};

function parsePositiveInt(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return undefined;
  return parsed;
}

function normalizeDriver(value: string | null): DriverMode | undefined {
  if (!value) return undefined;
  if (value === 'with' || value === 'with_driver') return 'with';
  if (value === 'without' || value === 'without_driver') return 'without';
  return undefined;
}

function normalizeZone(value: string | null): TravelZone | undefined {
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

function normalizeSort(value: string | null): SortMode {
  if (value === 'price_low' || value === 'price_high' || value === 'rating') return value;
  return 'recommended';
}

function normalizeCarType(value: string | null): CarTypeFilter {
  if (value === 'sedan' || value === 'suv' || value === 'luxury') return value;
  return 'all';
}

function parseFilters(params: URLSearchParams): URLFilterState {
  return {
    city: params.get('city')?.trim() || undefined,
    from: params.get('from') || undefined,
    to: params.get('to') || undefined,
    driverMode: normalizeDriver(params.get('driver')),
    travelZone: normalizeZone(params.get('zone')),
    cargoPreset: normalizeCargoPreset(params.get('cargoPreset')),
    minCargoVolumeL: parsePositiveInt(params.get('minCargoL')),
    requiresSeatsFoldFlat: params.get('seatsFlat') === '1',
    dailyKmEstimate: parsePositiveInt(params.get('dailyKm')),
    totalKmEstimate: parsePositiveInt(params.get('totalKm')),
    priceMax: parsePositiveInt(params.get('priceMax')),
    carType: normalizeCarType(params.get('carType')),
    sort: normalizeSort(params.get('sort')),
  };
}

function buildSearchParams(state: URLFilterState): URLSearchParams {
  const params = new URLSearchParams();

  if (state.city?.trim()) params.set('city', state.city.trim());
  if (state.from) params.set('from', state.from);
  if (state.to) params.set('to', state.to);
  if (state.driverMode) params.set('driver', state.driverMode);
  if (state.travelZone) params.set('zone', state.travelZone);
  if (state.cargoPreset) params.set('cargoPreset', state.cargoPreset);
  if (state.minCargoVolumeL) params.set('minCargoL', String(state.minCargoVolumeL));
  if (state.requiresSeatsFoldFlat) params.set('seatsFlat', '1');
  if (state.dailyKmEstimate) params.set('dailyKm', String(state.dailyKmEstimate));
  if (state.totalKmEstimate) params.set('totalKm', String(state.totalKmEstimate));
  if (state.priceMax) params.set('priceMax', String(state.priceMax));
  if (state.carType && state.carType !== 'all') params.set('carType', state.carType);
  if (state.sort && state.sort !== 'recommended') params.set('sort', state.sort);

  return params;
}

function formatDate(value?: string): string {
  if (!value) return 'Flexible';
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return 'Flexible';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(parsed);
}

function formatDateRange(from?: string, to?: string): string {
  if (!from && !to) return 'Flexible dates';
  return `${formatDate(from)} - ${formatDate(to)}`;
}

function driverLabel(mode?: DriverMode): string {
  if (mode === 'with') return 'With driver';
  return 'Without driver';
}

function driverSummaryLabel(mode?: DriverMode): string {
  if (!mode) return 'Select driver status';
  return driverLabel(mode);
}

function zoneLabel(zone?: TravelZone): string {
  if (zone === 'city') return 'Within city';
  if (zone === 'province') return 'Within province';
  if (zone === 'canada') return 'Cross-province';
  if (zone === 'unsure') return 'Not sure yet';
  return 'Any zone';
}

function ratingLabel(value: number, reviews: number): string {
  return `${value.toFixed(1)} (${reviews})`;
}

function baseState(): URLFilterState {
  return {
    city: undefined,
    from: undefined,
    to: undefined,
    driverMode: undefined,
    travelZone: undefined,
    cargoPreset: undefined,
    minCargoVolumeL: undefined,
    requiresSeatsFoldFlat: undefined,
    dailyKmEstimate: undefined,
    totalKmEstimate: undefined,
    priceMax: undefined,
    carType: 'all',
    sort: 'recommended',
  };
}

function applyCargoAssistantFilters(
  state: URLFilterState,
  filters: CargoAssistantFilters,
): URLFilterState {
  return {
    ...state,
    cargoPreset: filters.cargoPreset ?? undefined,
    minCargoVolumeL: filters.minCargoVolumeL ?? undefined,
    requiresSeatsFoldFlat: filters.requiresSeatsFoldFlat === true ? true : undefined,
  };
}

function hash(value: string): number {
  let out = 0;
  for (let i = 0; i < value.length; i += 1) {
    out = (out * 31 + value.charCodeAt(i)) % 100000;
  }
  return Math.abs(out);
}

function normalizeMapKey(value?: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[^a-z\s]/g, '')
    .replace(/\s/g, '_');
}

function deriveMapPoint(item: InventoryItem, index: number): MapPoint {
  const cityKey = normalizeMapKey(item.car.city);
  const locationKey = normalizeMapKey(item.location);
  const matched =
    MAP_CITY_POINTS[cityKey] ||
    Object.entries(MAP_CITY_POINTS).find(([key]) => locationKey.includes(key))?.[1];

  const seed = hash(`${item.id}_${item.location}_${index}`);
  const jitterLat = ((seed % 9) - 4) * 0.008;
  const jitterLng = (((seed >> 3) % 9) - 4) * 0.01;

  if (matched) {
    return {
      lat: matched.lat + jitterLat,
      lng: matched.lng + jitterLng,
      label: item.car.city || item.location,
      approximate: false,
    };
  }

  return {
    lat: 51.0447 + (((seed % 25) - 12) * 0.012),
    lng: -114.0719 + ((((seed >> 4) % 25) - 12) * 0.016),
    label: item.car.city || item.location,
    approximate: true,
  };
}

export function CarSearch() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout, isAuthReady } = useAuth();

  const sectionRefs = useRef<Record<FilterSection, HTMLElement | null>>({
    pickup: null,
    dates: null,
    driver: null,
    zone: null,
    cargo: null,
    daily: null,
    total: null,
    price: null,
    type: null,
  });

  const queryString = searchParams.toString();
  const appliedFilters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const effectiveDriverMode = appliedFilters.driverMode || 'without';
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

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [focusSection, setFocusSection] = useState<FilterSection | null>(null);
  const [draftFilters, setDraftFilters] = useState<URLFilterState>(appliedFilters);
  const [isScrolled, setIsScrolled] = useState(false);
  const [visibleCount, setVisibleCount] = useState(9);
  const [showIncompatible, setShowIncompatible] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [resultsView, setResultsView] = useState<ResultsViewMode>('split');
  const [selectedMapCarId, setSelectedMapCarId] = useState<string | null>(null);
  const [cargoAssistantChoiceId, setCargoAssistantChoiceId] = useState<CargoAssistantChoiceId | null>(null);
  const [cargoAssistantInput, setCargoAssistantInput] = useState('');
  const [cargoAssistantStatus, setCargoAssistantStatus] =
    useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [cargoAssistantMessage, setCargoAssistantMessage] = useState<string | null>(null);
  const [cargoAssistantSummary, setCargoAssistantSummary] = useState<string | null>(null);

  const cargoAssistantChoice = useMemo(
    () =>
      cargoAssistantChoiceId
        ? CARGO_ASSISTANT_CHOICES.find((option) => option.id === cargoAssistantChoiceId) ?? null
        : null,
    [cargoAssistantChoiceId],
  );

  const cargoAssistantPrompt = useMemo(() => {
    const parts = [
      cargoAssistantChoice?.prompt,
      cargoAssistantInput.trim(),
    ].filter((part): part is string => Boolean(part && part.trim()));
    return parts.join(' ');
  }, [cargoAssistantChoice, cargoAssistantInput]);

  const commitFilters = useCallback(
    (next: URLFilterState) => {
      setVisibleCount(9);
      setShowIncompatible(false);
      setSearchParams(buildSearchParams(next));
    },
    [setSearchParams],
  );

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

  const bookingsNotificationQuery = useQuery({
    queryKey: ['rentee_search_notifications', user?.id || 'guest'],
    queryFn: () => fetchRenteeBookings(),
    enabled: !!user && !!readAuthToken(),
  });

  const renterNotificationMeta = useMemo(() => {
    const bookings = bookingsNotificationQuery.data ?? [];
    const now = new Date();

    return {
      pendingCount: bookings.filter((booking) => booking.status === 'pending').length,
      upcomingCount: bookings.filter((booking) => {
        if (booking.status !== 'approved') return false;
        const end = new Date(booking.endDate);
        return !Number.isNaN(end.getTime()) && end.getTime() >= now.getTime();
      }).length,
    };
  }, [bookingsNotificationQuery.data]);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!filtersOpen || !focusSection) return;
    const timer = window.setTimeout(() => {
      sectionRefs.current[focusSection]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [filtersOpen, focusSection]);

  const inventoryQuery = useQuery({
    queryKey: [
      'car_inventory',
      appliedFilters.city || '',
      appliedFilters.from || '',
      appliedFilters.to || '',
      effectiveDriverMode,
      appliedFilters.travelZone || '',
      appliedFilters.cargoPreset || '',
      appliedFilters.minCargoVolumeL || '',
      appliedFilters.requiresSeatsFoldFlat ? '1' : '',
      appliedFilters.dailyKmEstimate || '',
      appliedFilters.totalKmEstimate || '',
      appliedFilters.priceMax || '',
      appliedFilters.carType,
      appliedFilters.sort,
    ],
    queryFn: () =>
      fetchCarInventory({
        city: appliedFilters.city,
        from: appliedFilters.from,
        to: appliedFilters.to,
        driverMode: effectiveDriverMode,
        travelZone: appliedFilters.travelZone,
        cargoPreset: appliedFilters.cargoPreset,
        minCargoVolumeL: appliedFilters.minCargoVolumeL,
        requiresSeatsFoldFlat: appliedFilters.requiresSeatsFoldFlat,
        dailyKmEstimate: appliedFilters.dailyKmEstimate,
        totalKmEstimate: appliedFilters.totalKmEstimate,
        priceMax: appliedFilters.priceMax,
        carType: appliedFilters.carType,
        sort: appliedFilters.sort,
      } satisfies InventoryFilters),
    placeholderData: (previous) => previous,
  });

  const compatibleCars = useMemo(
    () => inventoryQuery.data?.compatible ?? [],
    [inventoryQuery.data?.compatible],
  );
  const incompatibleCars = useMemo(
    () => inventoryQuery.data?.incompatible ?? [],
    [inventoryQuery.data?.incompatible],
  );
  const hiddenByZoneCount = inventoryQuery.data?.hiddenByZoneCount || 0;
  const hiddenByCargoCount = inventoryQuery.data?.hiddenByCargoCount || 0;
  const visibleCars = compatibleCars.slice(0, visibleCount);
  const mapCars = useMemo(
    () => (showIncompatible ? [...compatibleCars, ...incompatibleCars] : compatibleCars),
    [compatibleCars, incompatibleCars, showIncompatible],
  );
  const hasMore = visibleCount < compatibleCars.length;
  const countVisible = showIncompatible ? compatibleCars.length + incompatibleCars.length : compatibleCars.length;
  const detailsQuery = queryString;
  const renteeInboxHref = buildInboxPath('rentee');
  const effectiveSelectedMapCarId =
    selectedMapCarId && mapCars.some((item) => item.id === selectedMapCarId)
      ? selectedMapCarId
      : mapCars[0]?.id ?? null;
  const selectedMapCar =
    mapCars.find((item) => item.id === effectiveSelectedMapCarId) ?? mapCars[0] ?? null;
  const mapPoints = useMemo(
    () => mapCars.map((item, index) => ({ item, point: deriveMapPoint(item, index) })),
    [mapCars],
  );

  useEffect(() => {
    if (inventoryQuery.isLoading) return;

    const ctx = gsap.context(() => {
      gsap.from('.inventory-hero-item', {
        y: 22,
        opacity: 0,
        duration: 0.72,
        stagger: 0.08,
        ease: 'power3.out',
      });

      gsap.from('.chip-item', {
        y: 16,
        opacity: 0,
        duration: 0.56,
        stagger: 0.05,
        ease: 'power2.out',
      });

      gsap.from('.inventory-card', {
        y: 24,
        opacity: 0,
        duration: 0.64,
        stagger: 0.06,
        ease: 'power3.out',
        immediateRender: false,
        clearProps: 'transform,opacity',
      });

      gsap.from('.incompatible-card', {
        y: 18,
        opacity: 0,
        duration: 0.54,
        stagger: 0.06,
        ease: 'power2.out',
        immediateRender: false,
        clearProps: 'transform,opacity',
      });
    }, pageRef);

    return () => ctx.revert();
  }, [inventoryQuery.isLoading, queryString, showIncompatible, compatibleCars.length, incompatibleCars.length]);

  useEffect(() => {
    const syncView = () => {
      if (window.innerWidth < 1100) {
        setResultsView((current) => (current === 'split' ? 'list' : current));
      } else {
        setResultsView((current) => (current === 'list' ? 'split' : current));
      }
    };

    syncView();
    window.addEventListener('resize', syncView);
    return () => window.removeEventListener('resize', syncView);
  }, []);

  
  const initials = useMemo(() => {
    if (!user?.name) return 'RT';
    const parts = user.name.split(' ').filter(Boolean).slice(0, 2);
    return parts.map((part) => part[0].toUpperCase()).join('');
  }, [user]);

  const handleLogout = () => {
    logout();
    navigate('/login?mode=rent');
  };

  const openFilters = (section?: FilterSection) => {
    setDraftFilters(appliedFilters);
    setFocusSection(section || null);
    setFiltersOpen(true);
  };

  const clearAll = () => {
    commitFilters(baseState());
    setCargoAssistantStatus('idle');
    setCargoAssistantMessage(null);
    setCargoAssistantSummary(null);
  };

  const chips = useMemo<ChipConfig[]>(() => {
    const next: ChipConfig[] = [];

    if (appliedFilters.city) {
      next.push({
        id: 'city',
        label: appliedFilters.city,
        section: 'pickup',
        onRemove: () => commitFilters({ ...appliedFilters, city: undefined }),
      });
    }

    if (appliedFilters.from || appliedFilters.to) {
      next.push({
        id: 'dates',
        label: formatDateRange(appliedFilters.from, appliedFilters.to),
        section: 'dates',
        onRemove: () => commitFilters({ ...appliedFilters, from: undefined, to: undefined }),
      });
    }

    if (appliedFilters.driverMode) {
      next.push({
        id: 'driver',
        label: driverLabel(appliedFilters.driverMode),
        section: 'driver',
        onRemove: () => commitFilters({ ...appliedFilters, driverMode: undefined }),
      });
    }

    if (appliedFilters.travelZone && appliedFilters.travelZone !== 'unsure') {
      next.push({
        id: 'zone',
        label: zoneLabel(appliedFilters.travelZone),
        section: 'zone',
        onRemove: () => commitFilters({ ...appliedFilters, travelZone: undefined }),
      });
    }

    if (appliedFilters.cargoPreset) {
      next.push({
        id: 'cargoPreset',
        label: cargoPresetLabel(appliedFilters.cargoPreset),
        section: 'cargo',
        onRemove: () => commitFilters({ ...appliedFilters, cargoPreset: undefined }),
      });
    }

    if (appliedFilters.minCargoVolumeL) {
      next.push({
        id: 'minCargoL',
        label: `Cargo >= ${appliedFilters.minCargoVolumeL}L`,
        section: 'cargo',
        onRemove: () => commitFilters({ ...appliedFilters, minCargoVolumeL: undefined }),
      });
    }

    if (appliedFilters.requiresSeatsFoldFlat) {
      next.push({
        id: 'seatsFlat',
        label: 'Seats fold flat',
        section: 'cargo',
        onRemove: () => commitFilters({ ...appliedFilters, requiresSeatsFoldFlat: undefined }),
      });
    }

    if (appliedFilters.dailyKmEstimate) {
      next.push({
        id: 'dailyKm',
        label: `${appliedFilters.dailyKmEstimate} km/day`,
        section: 'daily',
        onRemove: () => commitFilters({ ...appliedFilters, dailyKmEstimate: undefined }),
      });
    }

    if (appliedFilters.totalKmEstimate) {
      next.push({
        id: 'totalKm',
        label: `${appliedFilters.totalKmEstimate} km total`,
        section: 'total',
        onRemove: () => commitFilters({ ...appliedFilters, totalKmEstimate: undefined }),
      });
    }

    if (appliedFilters.priceMax) {
      next.push({
        id: 'price',
        label: `Up to $${appliedFilters.priceMax}/day`,
        section: 'price',
        onRemove: () => commitFilters({ ...appliedFilters, priceMax: undefined }),
      });
    }

    if (appliedFilters.carType !== 'all') {
      next.push({
        id: 'type',
        label: appliedFilters.carType[0].toUpperCase() + appliedFilters.carType.slice(1),
        section: 'type',
        onRemove: () => commitFilters({ ...appliedFilters, carType: 'all' }),
      });
    }

    return next;
  }, [appliedFilters, commitFilters]);

  if (!user) return null;

  const applyDraftFilters = () => {
    commitFilters(draftFilters);
    setFiltersOpen(false);
  };

  const resetDraftFilters = () => {
    setDraftFilters({
      ...draftFilters,
      travelZone: undefined,
      cargoPreset: undefined,
      minCargoVolumeL: undefined,
      requiresSeatsFoldFlat: undefined,
      dailyKmEstimate: undefined,
      totalKmEstimate: undefined,
      priceMax: undefined,
      carType: 'all',
    });
    setCargoAssistantStatus('idle');
    setCargoAssistantMessage(null);
    setCargoAssistantSummary(null);
  };

  const clearCargoAssistant = () => {
    setCargoAssistantChoiceId(null);
    setCargoAssistantInput('');
    setCargoAssistantStatus('idle');
    setCargoAssistantMessage(null);
    setCargoAssistantSummary(null);
  };

  const handleCargoAssistantApply = async () => {
    if (!cargoAssistantPrompt.trim()) {
      setCargoAssistantStatus('error');
      setCargoAssistantSummary(null);
      setCargoAssistantMessage('Pick a cargo option or describe what you need to move first.');
      return;
    }

    setCargoAssistantStatus('loading');
    setCargoAssistantMessage(null);
    setCargoAssistantSummary(null);

    try {
      const result = await interpretCargoAssistantPrompt(cargoAssistantPrompt);

      if (!result.valid) {
        setCargoAssistantStatus('error');
        setCargoAssistantMessage(result.message);
        return;
      }

      setDraftFilters((prev) => applyCargoAssistantFilters(prev, result.filters));
      setCargoAssistantStatus('success');
      setCargoAssistantMessage(result.message || 'Applied suggested cargo filters.');
      setCargoAssistantSummary(result.summary ?? null);
    } catch (error) {
      setCargoAssistantStatus('error');
      setCargoAssistantSummary(null);
      setCargoAssistantMessage(
        error instanceof Error
          ? error.message
          : 'Could not interpret that cargo request right now.',
      );
    }
  };

  const locationTitle = appliedFilters.city || 'your area';
  const dateSummary = formatDateRange(appliedFilters.from, appliedFilters.to);
  const driverSummary = driverSummaryLabel(appliedFilters.driverMode);
  const popularDailyActive =
    !!appliedFilters.dailyKmEstimate &&
    appliedFilters.dailyKmEstimate >= 100 &&
    appliedFilters.dailyKmEstimate <= 250;
  const strollerQuickActive = appliedFilters.cargoPreset === 'stroller';
  const largeSuitcaseQuickActive = appliedFilters.cargoPreset === 'suitcase_large_3';

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply" style={{ backgroundImage: NOISE_TEXTURE }} />

      <div className="relative z-20 pb-20">
        <nav
          className="pointer-events-none fixed left-1/2 top-5 z-50 w-[94%] max-w-[1240px] -translate-x-1/2 transition-all duration-700"
          style={{ transitionTimingFunction: 'cubic-bezier(0.87, 0, 0.13, 1)' }}
        >
          <div
            className={`pointer-events-auto flex items-center justify-between rounded-full px-4 py-3 transition-all duration-700 sm:px-6 ${
              isScrolled
                ? 'border border-[#2C2F33]/12 bg-[#F4EFE8]/86 text-[#121417] shadow-[0_20px_46px_rgba(18,20,23,0.16)] backdrop-blur-xl'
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
                to="/rentee/trips"
                className="inline-flex h-10 items-center justify-center rounded-full border border-current/25 bg-white/70 px-4 text-sm font-medium transition hover:scale-[1.03]"
              >
                Trips
              </Link>

              <Link
                to={renteeInboxHref}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-current/25 bg-white/70 px-4 text-sm font-medium transition hover:scale-[1.03]"
                aria-label="Messages"
              >
                <Inbox className="size-4" />
                <span>Messages</span>
              </Link>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-current/25 bg-white/70 transition hover:scale-[1.03]"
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
                      onSelect={() => navigate(renteeInboxHref)}
                    >
                      {unreadCount} unread message{unreadCount > 1 ? 's' : ''}
                    </DropdownMenuItem>
                  )}
                  {renterNotificationMeta.pendingCount > 0 && (
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/rentee/trips?tab=pending')}
                    >
                      {renterNotificationMeta.pendingCount} pending request{renterNotificationMeta.pendingCount > 1 ? 's' : ''}
                    </DropdownMenuItem>
                  )}
                  {renterNotificationMeta.upcomingCount > 0 && (
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/rentee/trips?tab=upcoming')}
                    >
                      {renterNotificationMeta.upcomingCount} approved upcoming trip{renterNotificationMeta.upcomingCount > 1 ? 's' : ''}
                    </DropdownMenuItem>
                  )}
                  {unreadCount === 0 &&
                    renterNotificationMeta.pendingCount === 0 &&
                    renterNotificationMeta.upcomingCount === 0 && (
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
                    className="inline-flex h-10 items-center gap-1 rounded-full border border-current/25 bg-white/70 px-2.5 transition hover:scale-[1.02]"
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

        <section className="px-4 pb-8 pt-32 sm:px-6 sm:pt-36">
          <div className="mx-auto w-[min(100%,1200px)]">
            <Link
              to="/rentee/dashboard"
              className="inventory-hero-item mb-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
            >
              <ArrowLeft className="size-4" />
              Back to Dashboard
            </Link>

            <div className="inventory-hero-item rounded-[2.6rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-6 shadow-[0_24px_54px_rgba(18,20,23,0.08)] sm:p-8">
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="mb-2 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/66">Inventory</p>
                  <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">
                    Cars near <span className="[font-family:'Cormorant_Garamond',serif] italic text-[#D85C2F]">{locationTitle}</span>
                  </h1>
                  <p className="mt-3 text-sm text-[#2C2F33]/72 sm:text-base">
                    {dateSummary} · {driverSummary}
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="rounded-2xl border border-[#2C2F33]/12 bg-white px-4 py-3">
                    <p className="text-xs uppercase tracking-[0.12em] text-[#2C2F33]/58">Available</p>
                    <p className="text-xl font-semibold text-[#121417]">
                      {inventoryQuery.isLoading ? '--' : countVisible} cars
                    </p>
                  </div>
                  <div className="min-w-[220px]">
                    <Select value={appliedFilters.sort} onValueChange={(value) => commitFilters({ ...appliedFilters, sort: value as SortMode })}>
                      <SelectTrigger className={`h-11 rounded-2xl border-[#2C2F33]/14 bg-white px-4 text-[#121417] ${FILTER_HOVER_SOFT_CLASS}`}>
                        <SelectValue placeholder="Sort" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl border-[#2C2F33]/14 bg-[#FFF7EF]">
                        {SORT_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="px-4 pb-6 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)]">
            {inventoryQuery.isLoading ? (
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div key={index} className="h-9 w-32 animate-pulse rounded-full border border-[#2C2F33]/10 bg-white/80" />
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {chips.map((chip) => (
                  <ActiveChip key={chip.id} label={chip.label} onEdit={() => openFilters(chip.section)} onRemove={chip.onRemove} />
                ))}

                <button
                  type="button"
                  onClick={() => openFilters()}
                  className={`chip-item inline-flex min-h-9 items-center gap-2 rounded-full border border-[#D85C2F]/34 bg-[#D85C2F]/12 px-3 text-xs font-semibold text-[#D85C2F] hover:bg-[#D85C2F]/18 ${FILTER_HOVER_SOFT_CLASS}`}
                >
                  <SlidersHorizontal className="size-3.5" />
                  Filters
                </button>

                <QuickFilterChip
                  label="Without driver"
                  active={appliedFilters.driverMode === 'without'}
                  onClick={() =>
                    commitFilters({
                      ...appliedFilters,
                      driverMode: appliedFilters.driverMode === 'without' ? undefined : 'without',
                    })
                  }
                />
                <QuickFilterChip
                  label="With driver"
                  active={appliedFilters.driverMode === 'with'}
                  onClick={() =>
                    commitFilters({
                      ...appliedFilters,
                      driverMode: appliedFilters.driverMode === 'with' ? undefined : 'with',
                    })
                  }
                />
                <QuickFilterChip
                  label="Within province"
                  active={appliedFilters.travelZone === 'province'}
                  onClick={() =>
                    commitFilters({
                      ...appliedFilters,
                      travelZone: appliedFilters.travelZone === 'province' ? undefined : 'province',
                    })
                  }
                />
                <QuickFilterChip
                  label="100-250 km/day"
                  active={popularDailyActive}
                  onClick={() =>
                    commitFilters({
                      ...appliedFilters,
                      dailyKmEstimate: popularDailyActive ? undefined : 180,
                    })
                  }
                />
                <QuickFilterChip
                  label="Fits stroller"
                  active={strollerQuickActive}
                  onClick={() =>
                    commitFilters({
                      ...appliedFilters,
                      cargoPreset: strollerQuickActive ? undefined : 'stroller',
                    })
                  }
                />
                <QuickFilterChip
                  label="Fits 3 large suitcases"
                  active={largeSuitcaseQuickActive}
                  onClick={() =>
                    commitFilters({
                      ...appliedFilters,
                      cargoPreset: largeSuitcaseQuickActive ? undefined : 'suitcase_large_3',
                    })
                  }
                />

                {chips.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAll}
                    className={`chip-item inline-flex min-h-9 items-center rounded-full px-2 text-xs text-[#2C2F33]/66 hover:text-[#121417] ${FILTER_HOVER_SOFT_CLASS}`}
                  >
                    Clear all
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="px-4 pb-16 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)]">
            {inventoryQuery.isError ? (
              <ErrorState onRetry={() => inventoryQuery.refetch()} />
            ) : inventoryQuery.isLoading ? (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <InventorySkeleton key={index} />
                ))}
              </div>
            ) : (
              <>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.12em] text-[#2C2F33]/60">Browse results</p>
                    <p className="mt-1 text-sm text-[#2C2F33]/72">
                      Switch views to scan listings on a lightweight area map.
                    </p>
                  </div>

                  <div className="inline-flex rounded-full border border-[#2C2F33]/14 bg-white p-1 shadow-[0_12px_28px_rgba(18,20,23,0.06)]">
                    <ViewModeButton
                      label="List"
                      active={resultsView === 'list'}
                      onClick={() => setResultsView('list')}
                    />
                    <ViewModeButton
                      label="Split"
                      active={resultsView === 'split'}
                      onClick={() => setResultsView('split')}
                    />
                    <ViewModeButton
                      label="Map"
                      active={resultsView === 'map'}
                      onClick={() => setResultsView('map')}
                    />
                  </div>
                </div>

                {(hiddenByZoneCount > 0 || hiddenByCargoCount > 0) && !showIncompatible && (
                  <div className="mb-5 flex flex-col gap-3 rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-4 text-sm shadow-[0_14px_34px_rgba(18,20,23,0.07)] sm:flex-row sm:items-center sm:justify-between">
                    <p className="inline-flex items-center gap-2 text-[#2C2F33]/78">
                      <ShieldCheck className="size-4 text-[#D85C2F]" />
                      {hiddenByZoneCount + hiddenByCargoCount} cars hidden due to route or cargo restrictions.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowIncompatible(true)}
                      className={`w-fit rounded-full border border-[#D85C2F]/35 bg-[#D85C2F]/12 px-4 py-1.5 text-xs font-semibold text-[#D85C2F] hover:bg-[#D85C2F]/20 ${FILTER_HOVER_SOFT_CLASS}`}
                    >
                      Show anyway
                    </button>
                  </div>
                )}

                {!compatibleCars.length ? (
                  <EmptyState onClear={clearAll} />
                ) : (
                  <div
                    className={`gap-5 ${
                      resultsView === 'split'
                        ? 'grid xl:grid-cols-[minmax(0,1fr)_380px]'
                        : 'space-y-5'
                    }`}
                  >
                    {(resultsView === 'split' || resultsView === 'list') && (
                      <div>
                        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                          {visibleCars.map((item) => (
                            <InventoryCard
                              key={item.id}
                              item={item}
                              dailyKmEstimate={appliedFilters.dailyKmEstimate}
                              cargoFiltersActive={Boolean(appliedFilters.cargoPreset || appliedFilters.minCargoVolumeL || appliedFilters.requiresSeatsFoldFlat)}
                              cargoPreset={appliedFilters.cargoPreset}
                              minCargoVolumeL={appliedFilters.minCargoVolumeL}
                              requiresSeatsFoldFlat={appliedFilters.requiresSeatsFoldFlat}
                              detailsQuery={detailsQuery}
                              isHighlighted={effectiveSelectedMapCarId === item.id}
                              onPreview={() => setSelectedMapCarId(item.id)}
                            />
                          ))}
                        </div>

                        {hasMore && (
                          <div className="mt-8 flex justify-center">
                            <button
                              type="button"
                              onClick={() => setVisibleCount((value) => value + 6)}
                              className="rounded-full border border-[#2C2F33]/16 bg-white px-6 py-2.5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                            >
                              Load more cars
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {(resultsView === 'split' || resultsView === 'map') && (
                      <div className={resultsView === 'split' ? 'xl:sticky xl:top-28 xl:self-start' : ''}>
                        <SearchResultsMap
                          items={mapPoints}
                          selectedCarId={effectiveSelectedMapCarId}
                          onSelect={setSelectedMapCarId}
                          locationTitle={locationTitle}
                          selectedCar={selectedMapCar}
                          detailsQuery={detailsQuery}
                          viewMode={resultsView}
                        />
                      </div>
                    )}
                  </div>
                )}

                {showIncompatible && incompatibleCars.length > 0 && (
                  <div className="mt-10">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <h3 className="text-2xl font-semibold leading-tight">Incompatible with your current trip filters</h3>
                      <button
                        type="button"
                        onClick={() => setShowIncompatible(false)}
                        className="rounded-full border border-[#2C2F33]/16 bg-white px-4 py-2 text-xs font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                      >
                        Hide section
                      </button>
                    </div>
                    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                      {incompatibleCars.map((item) => (
                        <InventoryCard
                          key={`incompatible-${item.id}`}
                          item={item}
                          dailyKmEstimate={appliedFilters.dailyKmEstimate}
                          cargoFiltersActive={Boolean(appliedFilters.cargoPreset || appliedFilters.minCargoVolumeL || appliedFilters.requiresSeatsFoldFlat)}
                          cargoPreset={appliedFilters.cargoPreset}
                          minCargoVolumeL={appliedFilters.minCargoVolumeL}
                          requiresSeatsFoldFlat={appliedFilters.requiresSeatsFoldFlat}
                          detailsQuery={detailsQuery}
                          incompatible
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="bottom" className="max-h-[90vh] rounded-t-[2.2rem] border-[#2C2F33]/16 bg-[#F4EFE8] p-0 text-[#121417]">
          <SheetHeader className="border-b border-[#2C2F33]/12 px-4 py-4 sm:px-6">
            <SheetTitle className="text-left text-xl">Refine your trip filters</SheetTitle>
            <p className="text-left text-sm text-[#2C2F33]/72">
              Tune your route, distance, and preferences to find the best fit.
            </p>
          </SheetHeader>

          <div className="space-y-6 overflow-y-auto px-4 pb-6 pt-4 sm:px-6">
            <section ref={(node) => { sectionRefs.current.pickup = node; }} className="rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
              <p className="mb-2 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/62">Pickup location</p>
              <input
                type="text"
                value={draftFilters.city || ''}
                onChange={(event) => setDraftFilters((prev) => ({ ...prev, city: event.target.value || undefined }))}
                placeholder="e.g., Calgary"
                className="h-11 w-full rounded-2xl border border-[#2C2F33]/14 bg-white px-4 text-sm outline-none transition placeholder:text-[#2C2F33]/46 focus:border-[#D85C2F]/45"
              />
            </section>

            <section ref={(node) => { sectionRefs.current.dates = node; }} className="rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
              <p className="mb-3 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/62">Date range</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label>
                  <span className="mb-2 block text-xs text-[#2C2F33]/66">From</span>
                  <input
                    type="date"
                    value={draftFilters.from || ''}
                    onChange={(event) => setDraftFilters((prev) => ({ ...prev, from: event.target.value || undefined }))}
                    className="h-11 w-full rounded-2xl border border-[#2C2F33]/14 bg-white px-3 text-sm outline-none transition focus:border-[#D85C2F]/45"
                  />
                </label>
                <label>
                  <span className="mb-2 block text-xs text-[#2C2F33]/66">To</span>
                  <input
                    type="date"
                    value={draftFilters.to || ''}
                    onChange={(event) => setDraftFilters((prev) => ({ ...prev, to: event.target.value || undefined }))}
                    className="h-11 w-full rounded-2xl border border-[#2C2F33]/14 bg-white px-3 text-sm outline-none transition focus:border-[#D85C2F]/45"
                  />
                </label>
              </div>
            </section>

            <section ref={(node) => { sectionRefs.current.driver = node; }} className="rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
              <p className="mb-3 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/62">Driver mode</p>
              <div className="grid grid-cols-2 rounded-full border border-[#2C2F33]/14 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setDraftFilters((prev) => ({ ...prev, driverMode: 'without' }))}
                  className={`min-h-11 rounded-full px-3 text-sm font-semibold ${
                    (draftFilters.driverMode || 'without') === 'without'
                      ? 'bg-[#121417] text-white'
                      : 'text-[#2C2F33]/70 hover:text-[#121417]'
                  } ${FILTER_HOVER_CLASS}`}
                >
                  Without driver
                </button>
                <button
                  type="button"
                  onClick={() => setDraftFilters((prev) => ({ ...prev, driverMode: 'with' }))}
                  className={`min-h-11 rounded-full px-3 text-sm font-semibold ${
                    (draftFilters.driverMode || 'without') === 'with'
                      ? 'bg-[#121417] text-white'
                      : 'text-[#2C2F33]/70 hover:text-[#121417]'
                  } ${FILTER_HOVER_CLASS}`}
                >
                  With driver
                </button>
              </div>
            </section>

            <section ref={(node) => { sectionRefs.current.zone = node; }} className="rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
              <p className="mb-3 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/62">Travel zone</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ZONE_OPTIONS.map((zone) => (
                  <button
                    key={zone.value}
                    type="button"
                    onClick={() => setDraftFilters((prev) => ({ ...prev, travelZone: zone.value }))}
                    className={`min-h-11 rounded-full border px-3 text-xs font-semibold ${
                      (draftFilters.travelZone || 'unsure') === zone.value
                        ? 'border-[#D85C2F]/45 bg-[#D85C2F]/12 text-[#D85C2F]'
                        : 'border-[#2C2F33]/14 bg-white text-[#2C2F33]/76 hover:text-[#121417]'
                    } ${FILTER_HOVER_CLASS}`}
                  >
                    {zone.label}
                  </button>
                ))}
              </div>
            </section>

            <section ref={(node) => { sectionRefs.current.cargo = node; }} className="rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
              <p className="mb-3 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/62">Cargo needs</p>
              <div className="rounded-[1.9rem] border border-[#D85C2F]/18 bg-white p-4 shadow-[0_14px_32px_rgba(18,20,23,0.06)]">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-lg font-semibold text-[#121417]">Will it fit?</p>
                    <p className="mt-1 text-sm text-[#2C2F33]/68">
                      Pick a quick load or describe what you are moving. We will map it to Roadeo&apos;s existing cargo filters.
                    </p>
                  </div>
                  <span className="inline-flex w-fit rounded-full border border-[#D85C2F]/25 bg-[#D85C2F]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D85C2F]">
                    Advanced filter
                  </span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {CARGO_ASSISTANT_CHOICES.map((choice) => (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() =>
                        setCargoAssistantChoiceId((current) =>
                          current === choice.id ? null : choice.id,
                        )
                      }
                      className={`rounded-[1.5rem] border p-4 text-left ${
                        cargoAssistantChoiceId === choice.id
                          ? 'border-[#D85C2F]/45 bg-[#FFF7EF] shadow-[0_16px_34px_rgba(216,92,47,0.12)]'
                          : 'border-[#2C2F33]/12 bg-[#FCFAF7]'
                      } ${FILTER_HOVER_CLASS}`}
                    >
                      <span className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold ${choice.badgeClass}`}>
                        {choice.badge}
                      </span>
                      <p className="mt-3 text-base font-semibold text-[#121417]">{choice.title}</p>
                      <p className="mt-1 text-sm text-[#2C2F33]/62">{choice.helper}</p>
                    </button>
                  ))}
                </div>

                <div className="mt-4">
                  <label htmlFor="cargo-assistant-input" className="text-sm font-semibold text-[#121417]">
                    Or describe it yourself
                  </label>
                  <textarea
                    id="cargo-assistant-input"
                    value={cargoAssistantInput}
                    onChange={(event) => setCargoAssistantInput(event.target.value)}
                    placeholder="Examples: stroller and diaper bag, 4 moving boxes, golf clubs and a cooler, desk chair plus flat-pack shelves"
                    rows={4}
                    className="mt-2 w-full rounded-[1.35rem] border border-[#2C2F33]/14 bg-[#FCFAF7] px-4 py-3 text-sm text-[#121417] outline-none transition placeholder:text-[#2C2F33]/42 focus:border-[#D85C2F]/45 focus:ring-2 focus:ring-[#D85C2F]/12"
                  />
                  <p className="mt-2 text-xs text-[#2C2F33]/62">
                    Irrelevant requests get rejected so the assistant only fills real cargo filters.
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCargoAssistantApply}
                    disabled={!cargoAssistantPrompt.trim() || cargoAssistantStatus === 'loading'}
                    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white hover:border-[#121417] hover:bg-[#121417] disabled:cursor-not-allowed disabled:border-[#2C2F33]/18 disabled:bg-[#2C2F33]/14 disabled:text-[#2C2F33]/44 ${FILTER_HOVER_CLASS}`}
                  >
                    {cargoAssistantStatus === 'loading' && <RefreshCw className="size-4 animate-spin" />}
                    Suggest cargo filters
                  </button>

                  {(cargoAssistantChoiceId || cargoAssistantInput || cargoAssistantStatus !== 'idle') && (
                    <button
                      type="button"
                      onClick={clearCargoAssistant}
                      className={`inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/16 bg-white px-5 text-sm font-semibold text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white ${FILTER_HOVER_CLASS}`}
                    >
                      Clear prompt
                    </button>
                  )}
                </div>

                {cargoAssistantMessage && (
                  <div
                    role="status"
                    className={`mt-4 rounded-[1.35rem] border px-4 py-3 text-sm ${
                      cargoAssistantStatus === 'error'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {cargoAssistantSummary && (
                      <p className="mb-1 text-xs font-semibold uppercase tracking-[0.12em]">
                        {cargoAssistantSummary}
                      </p>
                    )}
                    <p>{cargoAssistantMessage}</p>
                  </div>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                {CARGO_PRESET_OPTIONS.map((preset) => (
                  <button
                    key={preset.preset}
                    type="button"
                    onClick={() =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        cargoPreset: prev.cargoPreset === preset.preset ? undefined : preset.preset,
                      }))
                    }
                    className={`min-h-11 rounded-2xl border px-3 text-xs font-semibold ${
                      draftFilters.cargoPreset === preset.preset
                        ? 'border-[#D85C2F]/45 bg-[#D85C2F]/12 text-[#D85C2F]'
                        : 'border-[#2C2F33]/14 bg-white text-[#2C2F33]/76 hover:text-[#121417]'
                    } ${FILTER_HOVER_CLASS}`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 rounded-2xl border border-[#2C2F33]/12 bg-white px-3 py-3">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="text-[#2C2F33]/72">Minimum cargo volume</span>
                  <span className="font-semibold text-[#121417]">
                    {draftFilters.minCargoVolumeL ? `${draftFilters.minCargoVolumeL}L` : 'No minimum'}
                  </span>
                </div>
                <input
                  type="range"
                  min={200}
                  max={900}
                  step={10}
                  value={draftFilters.minCargoVolumeL || 420}
                  onChange={(event) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      minCargoVolumeL: Number(event.target.value),
                    }))
                  }
                  className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[#2C2F33]/12 accent-[#D85C2F]"
                />
                <div className="mt-2 flex items-center justify-between text-xs text-[#2C2F33]/62">
                  <span>200L</span>
                  <button
                    type="button"
                    onClick={() => setDraftFilters((prev) => ({ ...prev, minCargoVolumeL: undefined }))}
                    className={`font-semibold text-[#2C2F33]/72 hover:text-[#121417] ${FILTER_HOVER_SOFT_CLASS}`}
                  >
                    No minimum
                  </button>
                  <span>900L</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    requiresSeatsFoldFlat: !prev.requiresSeatsFoldFlat,
                  }))
                }
                className={`mt-4 inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold ${
                  draftFilters.requiresSeatsFoldFlat
                    ? 'border-[#D85C2F]/45 bg-[#D85C2F]/12 text-[#D85C2F]'
                    : 'border-[#2C2F33]/14 bg-white text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white'
                } ${FILTER_HOVER_CLASS}`}
              >
                Seats fold flat
              </button>
            </section>

            <section ref={(node) => { sectionRefs.current.daily = node; }} className="rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs uppercase tracking-[0.12em] text-[#2C2F33]/62">Estimated daily distance</p>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#D85C2F]/35 bg-[#D85C2F]/12 px-2.5 py-1 text-xs font-semibold text-[#D85C2F]">
                  <Gauge className="size-3.5" />
                  {draftFilters.dailyKmEstimate || 180} km/day
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={500}
                step={10}
                value={draftFilters.dailyKmEstimate || 180}
                onChange={(event) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    dailyKmEstimate: Number(event.target.value),
                  }))
                }
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[#2C2F33]/12 accent-[#D85C2F]"
              />
              <p className="mt-3 text-xs text-[#2C2F33]/68">
                Listings often include around 200 km/day. Higher usage may add extra fees.
              </p>
            </section>

            <section ref={(node) => { sectionRefs.current.total = node; }} className="rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
              <p className="mb-2 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/62">Total trip distance (optional)</p>
              <input
                type="text"
                inputMode="numeric"
                value={draftFilters.totalKmEstimate ? String(draftFilters.totalKmEstimate) : ''}
                onChange={(event) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    totalKmEstimate: parsePositiveInt(event.target.value),
                  }))
                }
                placeholder="e.g., 800 km total"
                className="h-11 w-full rounded-2xl border border-[#2C2F33]/14 bg-white px-4 text-sm outline-none transition placeholder:text-[#2C2F33]/46 focus:border-[#D85C2F]/45"
              />
            </section>

            <section ref={(node) => { sectionRefs.current.price = node; }} className="rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
              <p className="mb-2 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/62">Price range (optional)</p>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="text-[#2C2F33]/72">Max per day</span>
                <span className="font-semibold text-[#121417]">
                  {draftFilters.priceMax ? `$${draftFilters.priceMax}` : 'Any'}
                </span>
              </div>
              <input
                type="range"
                min={35}
                max={220}
                step={5}
                value={draftFilters.priceMax || 220}
                onChange={(event) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    priceMax: Number(event.target.value),
                  }))
                }
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[#2C2F33]/12 accent-[#D85C2F]"
              />
              <button
                type="button"
                onClick={() => setDraftFilters((prev) => ({ ...prev, priceMax: undefined }))}
                className={`mt-3 text-xs font-semibold text-[#2C2F33]/66 hover:text-[#121417] ${FILTER_HOVER_SOFT_CLASS}`}
              >
                Remove price cap
              </button>
            </section>

            <section ref={(node) => { sectionRefs.current.type = node; }} className="rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
              <p className="mb-3 text-xs uppercase tracking-[0.12em] text-[#2C2F33]/62">Car type</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CAR_TYPE_OPTIONS.map((type) => (
                  <button
                    key={type.value}
                    type="button"
                    onClick={() => setDraftFilters((prev) => ({ ...prev, carType: type.value }))}
                    className={`min-h-11 rounded-full border px-3 text-xs font-semibold ${
                      draftFilters.carType === type.value
                        ? 'border-[#D85C2F]/45 bg-[#D85C2F]/12 text-[#D85C2F]'
                        : 'border-[#2C2F33]/14 bg-white text-[#2C2F33]/76 hover:text-[#121417]'
                    } ${FILTER_HOVER_CLASS}`}
                  >
                    {type.label}
                  </button>
                ))}
              </div>
            </section>
          </div>

          <SheetFooter className="border-t border-[#2C2F33]/12 bg-[#F4EFE8] px-4 py-4 sm:flex-row sm:justify-between sm:px-6">
            <button
              type="button"
              onClick={resetDraftFilters}
              className={`inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/18 bg-white px-5 text-sm font-semibold text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white ${FILTER_HOVER_CLASS}`}
            >
              Reset
            </button>
            <button
              type="button"
              onClick={applyDraftFilters}
              className={`inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white hover:border-[#121417] hover:bg-[#121417] ${FILTER_HOVER_CLASS}`}
            >
              Apply filters
            </button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
function ActiveChip({
  label,
  onEdit,
  onRemove,
}: {
  label: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onEdit}
      className={`chip-item inline-flex min-h-9 items-center gap-2 rounded-full border border-[#2C2F33]/14 bg-white px-3 text-xs font-medium text-[#121417] hover:border-[#D85C2F]/34 ${FILTER_HOVER_SOFT_CLASS}`}
    >
      <span>{label}</span>
      <span className="h-3.5 w-px bg-[#D85C2F]/45" />
      <span
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
        className={`inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#2C2F33]/18 text-[#2C2F33]/72 hover:border-[#121417] hover:text-[#121417] ${FILTER_HOVER_SOFT_CLASS}`}
      >
        <X className="size-3" />
      </span>
    </button>
  );
}

function QuickFilterChip({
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
      className={`chip-item inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-semibold ${
        active
          ? 'border-[#121417] bg-[#121417] text-white'
          : 'border-[#2C2F33]/14 bg-white text-[#2C2F33]/78 hover:border-[#121417] hover:bg-[#121417] hover:text-white'
      } ${FILTER_HOVER_SOFT_CLASS}`}
    >
      {label}
    </button>
  );
}

function InventoryCard({
  item,
  dailyKmEstimate,
  cargoFiltersActive,
  cargoPreset,
  minCargoVolumeL,
  requiresSeatsFoldFlat,
  detailsQuery,
  incompatible = false,
  isHighlighted = false,
  onPreview,
}: {
  item: InventoryItem;
  dailyKmEstimate?: number;
  cargoFiltersActive: boolean;
  cargoPreset?: CargoPreset;
  minCargoVolumeL?: number;
  requiresSeatsFoldFlat?: boolean;
  detailsQuery?: string;
  incompatible?: boolean;
  isHighlighted?: boolean;
  onPreview?: () => void;
}) {
  const extraKmWarning = !!dailyKmEstimate && dailyKmEstimate > item.includedKmPerDay;
  const cargoMismatch = cargoFiltersActive && item.cargoFitStatus !== 'match';
  const cargoWarning = item.cargoFitStatus === 'warning';
  const detailsHref = detailsQuery ? `/rentee/car/${item.id}?${detailsQuery}` : `/rentee/car/${item.id}`;

  return (
    <article
      onMouseEnter={onPreview}
      onFocus={onPreview}
      className={`${incompatible ? 'incompatible-card opacity-[0.92]' : 'inventory-card'} overflow-hidden rounded-[2rem] border bg-white shadow-[0_18px_46px_rgba(18,20,23,0.1)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_25px_56px_rgba(18,20,23,0.16)] ${
        isHighlighted
          ? 'border-[#D85C2F]/45 ring-2 ring-[#D85C2F]/16'
          : 'border-[#2C2F33]/12'
      }`}
    >
      <div className="relative h-56 overflow-hidden">
        <img
          src={item.imageUrl}
          alt={item.title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#121417]/62 via-[#121417]/8 to-transparent" />
        <span className="absolute bottom-4 left-4 rounded-full bg-[#121417]/84 px-3 py-1 text-xs font-semibold text-[#F4EFE8]">
          ${item.car.pricePerDay}/day
        </span>
      </div>

      <div className="space-y-4 px-5 py-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold leading-tight text-[#121417]">{item.title}</h3>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-2 py-1 text-xs text-[#121417]">
            <Star className="size-3 fill-[#D85C2F] text-[#D85C2F]" />
            {ratingLabel(item.rating, item.reviewCount)}
          </span>
        </div>

        <p className="inline-flex items-center gap-1.5 text-sm text-[#2C2F33]/74">
          <MapPin className="size-4 text-[#D85C2F]" />
          {item.location}
        </p>

        <div className="flex flex-wrap gap-2">
          {item.badges.map((badge) => (
            <span
              key={badge}
              className="rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1 text-xs text-[#2C2F33]/80"
            >
              {badge}
            </span>
          ))}

          {extraKmWarning && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
              Extra km fees may apply
            </span>
          )}

          {incompatible && (
            <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700">
              May not match selected filters
            </span>
          )}

          {cargoFiltersActive && cargoPreset && (
            <span
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                cargoMismatch
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {cargoMismatch ? `May not fit ${cargoPresetLabel(cargoPreset).toLowerCase()}` : `${cargoPresetLabel(cargoPreset)} ✅`}
            </span>
          )}

          {cargoFiltersActive && minCargoVolumeL && (
            <span
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                item.car.cargoVolumeL >= minCargoVolumeL
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              {item.car.cargoVolumeL >= minCargoVolumeL ? `Cargo >= ${minCargoVolumeL}L ✅` : `Cargo below ${minCargoVolumeL}L ⚠️`}
            </span>
          )}

          {cargoFiltersActive && requiresSeatsFoldFlat && (
            <span
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                item.car.seatsFoldFlat
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              {item.car.seatsFoldFlat ? 'Seats fold flat ✅' : 'Seats do not fold flat ⚠️'}
            </span>
          )}
        </div>

        {cargoFiltersActive && (
          <p className="text-xs text-[#2C2F33]/60">
            {cargoWarning && item.cargoFitReasons.length > 0 ? `${item.cargoFitReasons[0]} ` : ''}
            {CARGO_CONFIDENCE_TEXT}
          </p>
        )}

        <Link
          to={detailsHref}
          className="inline-flex w-full items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
        >
          View details
        </Link>
      </div>
    </article>
  );
}

function ViewModeButton({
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
      className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold ${
        active
          ? 'bg-[#121417] text-white shadow-[0_10px_20px_rgba(18,20,23,0.2)]'
          : 'text-[#2C2F33]/70 hover:bg-[#FFF7EF] hover:text-[#121417]'
      } ${FILTER_HOVER_SOFT_CLASS}`}
    >
      {label}
    </button>
  );
}

function SearchResultsMap({
  items,
  selectedCarId,
  onSelect,
  locationTitle,
  selectedCar,
  detailsQuery,
  viewMode,
}: {
  items: Array<{ item: InventoryItem; point: MapPoint }>;
  selectedCarId: string | null;
  onSelect: (carId: string) => void;
  locationTitle: string;
  selectedCar: InventoryItem | null;
  detailsQuery?: string;
  viewMode: ResultsViewMode;
}) {
  const detailsHref =
    selectedCar && detailsQuery
      ? `/rentee/car/${selectedCar.id}?${detailsQuery}`
      : selectedCar
        ? `/rentee/car/${selectedCar.id}`
        : '/rentee/search';

  return (
    <div className="overflow-hidden rounded-[2.2rem] border border-[#2C2F33]/12 bg-white shadow-[0_18px_46px_rgba(18,20,23,0.1)]">
      <div className="border-b border-[#2C2F33]/10 bg-[#FFF7EF] px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-[#2C2F33]/60">Map view</p>
            <h3 className="mt-1 text-xl font-semibold text-[#121417]">Browse around {locationTitle}</h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#D85C2F]/32 bg-[#D85C2F]/12 px-3 py-1 text-xs font-semibold text-[#D85C2F]">
            <Map className="size-3.5" />
            Approximate pins
          </span>
        </div>
      </div>

      <div className="relative h-[26rem] overflow-hidden">
        <div className="absolute left-4 top-4 z-[500] rounded-2xl border border-white/70 bg-white/86 px-3 py-2 text-xs text-[#2C2F33]/72 shadow-[0_10px_24px_rgba(18,20,23,0.08)] backdrop-blur">
          Listing pickup markers are approximate and grouped by city area.
        </div>

        <MapContainer
          center={[51.0447, -114.0719]}
          zoom={10}
          scrollWheelZoom
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <RefreshMapLayout viewMode={viewMode} />
          <FitMapToPoints items={items} />
          {items.map(({ item, point }) => {
            const active = item.id === selectedCarId;

            return (
              <CircleMarker
                key={item.id}
                center={[point.lat, point.lng]}
                radius={active ? 18 : 14}
                pathOptions={{
                  color: active ? '#121417' : '#ffffff',
                  weight: active ? 3 : 2,
                  fillColor: active ? '#D85C2F' : '#121417',
                  fillOpacity: 0.94,
                }}
                eventHandlers={{
                  click: () => onSelect(item.id),
                  mouseover: () => onSelect(item.id),
                }}
              >
                <Tooltip direction="top" offset={[0, -10]} opacity={1} permanent>
                  <div
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold shadow-[0_8px_18px_rgba(18,20,23,0.18)] ${
                      active
                        ? 'bg-[#D85C2F] text-white'
                        : 'bg-[#121417] text-[#F4EFE8]'
                    }`}
                  >
                    ${item.car.pricePerDay}
                  </div>
                </Tooltip>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>

      {selectedCar && (
        <div className="border-t border-[#2C2F33]/10 bg-white p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.12em] text-[#2C2F33]/58">Selected listing</p>
              <h4 className="mt-1 text-lg font-semibold text-[#121417]">{selectedCar.title}</h4>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-2.5 py-1 text-xs font-medium text-[#121417]">
              <MapPin className="size-3.5 text-[#D85C2F]" />
              {selectedCar.location}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {selectedCar.badges.slice(0, 3).map((badge) => (
              <span
                key={badge}
                className="rounded-full border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-1 text-xs text-[#2C2F33]/80"
              >
                {badge}
              </span>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#121417]">${selectedCar.car.pricePerDay}/day</p>
              <p className="text-xs text-[#2C2F33]/64">
                {items.find((entry) => entry.item.id === selectedCar.id)?.point.approximate
                  ? 'Placed using an approximate city-area position.'
                  : 'Placed using the listing city area.'}
              </p>
            </div>
            <Link
              to={detailsHref}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
            >
              View details
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function RefreshMapLayout({ viewMode }: { viewMode: ResultsViewMode }) {
  const map = useMap();

  useEffect(() => {
    const immediate = window.setTimeout(() => {
      map.invalidateSize();
    }, 0);

    const delayed = window.setTimeout(() => {
      map.invalidateSize();
    }, 220);

    return () => {
      window.clearTimeout(immediate);
      window.clearTimeout(delayed);
    };
  }, [map, viewMode]);

  return null;
}

function FitMapToPoints({
  items,
}: {
  items: Array<{ item: InventoryItem; point: MapPoint }>;
}) {
  const map = useMap();

  useEffect(() => {
    if (!items.length) return;

    if (items.length === 1) {
      map.setView([items[0].point.lat, items[0].point.lng], 12);
      return;
    }

    const bounds: LatLngBoundsExpression = items.map(({ point }) => [point.lat, point.lng]);
    map.fitBounds(bounds, { padding: [40, 40] });
  }, [items, map]);

  return null;
}

function InventorySkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-[2rem] border border-[#2C2F33]/10 bg-white">
      <div className="h-56 bg-[#2C2F33]/10" />
      <div className="space-y-3 px-5 py-5">
        <div className="h-5 w-2/3 rounded bg-[#2C2F33]/12" />
        <div className="h-4 w-1/2 rounded bg-[#2C2F33]/10" />
        <div className="h-6 w-full rounded-full bg-[#2C2F33]/10" />
        <div className="h-9 rounded-full bg-[#2C2F33]/10" />
      </div>
    </div>
  );
}

function EmptyState({ onClear }: { onClear: () => void }) {
  return (
    <div className="rounded-[2.2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] px-6 py-10 text-center shadow-[0_18px_44px_rgba(18,20,23,0.08)]">
      <h3 className="text-2xl font-semibold text-[#121417]">No cars match your filters</h3>
      <p className="mt-3 text-sm text-[#2C2F33]/74">
        Try widening travel zone, lowering daily km needs, or switching driver mode.
      </p>
      <button
        type="button"
        onClick={onClear}
        className={`mt-6 inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white hover:border-[#121417] hover:bg-[#121417] ${FILTER_HOVER_CLASS}`}
      >
        Clear filters
      </button>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-[2.2rem] border border-[#2C2F33]/12 bg-white px-6 py-10 text-center shadow-[0_18px_44px_rgba(18,20,23,0.08)]">
      <div className="mx-auto mb-4 inline-flex rounded-2xl bg-[#D85C2F]/12 p-3 text-[#D85C2F]">
        <RefreshCw className="size-5" />
      </div>
      <h3 className="text-2xl font-semibold text-[#121417]">Something went wrong</h3>
      <p className="mt-3 text-sm text-[#2C2F33]/74">
        We could not load the inventory right now. Please try again.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className={`mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#121417] bg-[#121417] px-5 text-sm font-semibold text-white hover:border-[#D85C2F] hover:bg-[#D85C2F] ${FILTER_HOVER_CLASS}`}
      >
        <RefreshCw className="size-4" />
        Retry
      </button>
    </div>
  );
}
