import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, CalendarRange, Car, Check, ChevronDown, Gauge, MapPin, Route, ShoppingBag } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { gsap } from 'gsap';
import { useAuth } from '../context/authShared';
import {
  CargoAssistantField,
  type CargoAssistantChoiceId,
} from '../components/CargoAssistantField';
import { clearStoredDraft, readStoredDraft, writeStoredDraft } from '../services/draftStorage';
import type { CargoPreset } from '../types';
import { CARGO_PRESET_OPTIONS, cargoPresetLabel } from '../utils/cargoFit';
import {
  dateOnlyFromCalendarDate,
  formatDateOnlyRange,
} from '../utils/dateOnly';

type DriverMode = 'with' | 'without';
type TripZone = 'within_city' | 'within_province' | 'cross_province' | 'not_sure';
type PresetKey = 'city' | 'day' | 'long';
type TripDetailsDraft = {
  cargoPreset: CargoPreset | null;
  cargoAssistantChoiceId: CargoAssistantChoiceId | null;
  cargoAssistantInput: string;
  dailyKm: number;
  minCargoVolumeL: number | null;
  requiresSeatsFoldFlat: boolean;
  showCargoAdvanced: boolean;
  totalKm: string;
  zone: TripZone | null;
};

const TRIP_DETAILS_DRAFT_STORAGE_PREFIX = 'roadeo_trip_details_draft';

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

const ZONE_OPTIONS: Array<{ value: TripZone; title: string; copy: string }> = [
  { value: 'within_city', title: 'Within city', copy: 'Short urban routes and local drives.' },
  { value: 'within_province', title: 'Within province', copy: 'Regional trips and nearby towns.' },
  { value: 'cross_province', title: 'Cross-province', copy: 'Longer routes across provinces.' },
  { value: 'not_sure', title: 'Not sure yet', copy: 'We can keep options flexible for now.' },
];

const KM_PRESETS: Array<{ key: PresetKey; label: string; helper: string; value: number }> = [
  { key: 'city', label: 'Under 100 km', helper: 'City errands', value: 90 },
  { key: 'day', label: '100-250 km', helper: 'Day trips', value: 180 },
  { key: 'long', label: '250+ km', helper: 'Long haul', value: 320 },
];

function presetCardClass(selected: boolean): string {
  return `rounded-3xl border px-4 py-3 text-left transition duration-300 ${
    selected
      ? 'scale-[1.01] border-[#D85C2F]/45 bg-[#D85C2F]/10 shadow-[0_12px_24px_rgba(216,92,47,0.16)]'
      : 'border-[#2C2F33]/12 bg-white hover:border-[#D85C2F]/32'
  }`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(base.getDate() + days);
  return next;
}

function toInputDate(value: Date): string {
  return dateOnlyFromCalendarDate(value);
}

function formatDateWindow(fromDate: string, toDate: string): string {
  if (!fromDate || !toDate) return 'Date pending';
  return formatDateOnlyRange(fromDate, toDate);
}

function normalizeDriverMode(value: string | null): DriverMode {
  return value === 'with' ? 'with' : 'without';
}

function normalizeZone(value: string | null): TripZone | null {
  if (value === 'within_city' || value === 'within_province' || value === 'cross_province' || value === 'not_sure') {
    return value;
  }
  return null;
}

function toInt(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function clampKm(value: number): number {
  return Math.min(500, Math.max(50, value));
}

function clampCargoVolume(value: number): number {
  return Math.min(900, Math.max(200, value));
}

function presetFromKm(value: number): PresetKey {
  if (value < 100) return 'city';
  if (value <= 250) return 'day';
  return 'long';
}

function driverModeLabel(mode: DriverMode): string {
  return mode === 'with' ? 'With driver' : 'Without driver';
}

function normalizeCargoPreset(value: string | null): CargoPreset | null {
  if (value === 'carry_on_2' || value === 'suitcase_large_3' || value === 'stroller') return value;
  return null;
}

function formatSavedAt(savedAt: string | null): string | null {
  if (!savedAt) return null;

  const parsed = new Date(savedAt);
  if (Number.isNaN(parsed.getTime())) return null;

  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

export function TripDetailsFilters() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAuthReady } = useAuth();

  const defaultFrom = useMemo(() => toInputDate(new Date()), []);
  const defaultTo = useMemo(() => toInputDate(addDays(new Date(), 2)), []);

  const [isPreparing, setIsPreparing] = useState(true);
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [zone, setZone] = useState<TripZone | null>(() => normalizeZone(searchParams.get('zone')));
  const [zoneError, setZoneError] = useState('');
  const [dailyKm, setDailyKm] = useState(() => {
    const parsed = toInt(searchParams.get('dailyKm'));
    return clampKm(parsed ?? 180);
  });
  const [totalKm, setTotalKm] = useState(() => searchParams.get('totalKm') || '');
  const [cargoPreset, setCargoPreset] = useState<CargoPreset | null>(() => normalizeCargoPreset(searchParams.get('cargoPreset')));
  const [cargoAssistantChoiceId, setCargoAssistantChoiceId] = useState<CargoAssistantChoiceId | null>(null);
  const [cargoAssistantInput, setCargoAssistantInput] = useState('');
  const [minCargoVolumeL, setMinCargoVolumeL] = useState<number | null>(() => {
    const parsed = toInt(searchParams.get('minCargoL'));
    return parsed ? clampCargoVolume(parsed) : null;
  });
  const [showCargoAdvanced, setShowCargoAdvanced] = useState(() => minCargoVolumeL !== null);
  const [requiresSeatsFoldFlat, setRequiresSeatsFoldFlat] = useState(() => searchParams.get('seatsFlat') === '1');

  const pickup = useMemo(
    () => searchParams.get('city')?.trim() || searchParams.get('pickup')?.trim() || 'Calgary',
    [searchParams]
  );
  const fromDate = useMemo(() => searchParams.get('from') || defaultFrom, [defaultFrom, searchParams]);
  const toDate = useMemo(() => searchParams.get('to') || defaultTo, [defaultTo, searchParams]);
  const driverMode = useMemo(() => normalizeDriverMode(searchParams.get('driver')), [searchParams]);

  const activePreset = useMemo(() => presetFromKm(dailyKm), [dailyKm]);
  const progressPct = 66;
  const draftHydratedRef = useRef(false);
  const tripDraftStorageKey = user?.id
    ? [
        TRIP_DETAILS_DRAFT_STORAGE_PREFIX,
        user.id,
        pickup.trim().toLowerCase(),
        fromDate,
        toDate,
        driverMode,
      ].join(':')
    : null;

  useEffect(() => {
    if (!isAuthReady) return;
    if (!user) navigate('/login?mode=rent');
  }, [isAuthReady, navigate, user]);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsPreparing(false), 260);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isPreparing) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      tl.from('.trip-filter-shell', {
        y: 28,
        opacity: 0,
        duration: 0.75,
        ease: 'power3.out',
      }).from(
        '.trip-filter-item',
        {
          y: 22,
          opacity: 0,
          duration: 0.68,
          stagger: 0.08,
          ease: 'power3.out',
        },
        '-=0.45'
      );

      gsap.from('.trip-filter-footer', {
        y: 20,
        opacity: 0,
        duration: 0.65,
        ease: 'power2.out',
      });
    }, pageRef);

    return () => ctx.revert();
  }, [isPreparing]);

  useEffect(() => {
    draftHydratedRef.current = false;
    const restoreTimer = window.setTimeout(() => {
      setDraftRestored(false);
      setDraftSavedAt(null);

      if (!tripDraftStorageKey) {
        return;
      }

      const storedDraft = readStoredDraft<TripDetailsDraft>(tripDraftStorageKey);
      if (storedDraft) {
        setZone(storedDraft.value.zone);
        setDailyKm(storedDraft.value.dailyKm);
        setTotalKm(storedDraft.value.totalKm);
        setCargoPreset(storedDraft.value.cargoPreset);
        setCargoAssistantChoiceId(storedDraft.value.cargoAssistantChoiceId ?? null);
        setCargoAssistantInput(storedDraft.value.cargoAssistantInput ?? '');
        setMinCargoVolumeL(storedDraft.value.minCargoVolumeL);
        setShowCargoAdvanced(storedDraft.value.showCargoAdvanced);
        setRequiresSeatsFoldFlat(storedDraft.value.requiresSeatsFoldFlat);
        setDraftRestored(true);
        setDraftSavedAt(storedDraft.savedAt);
      }

      draftHydratedRef.current = true;
    }, 0);

    return () => window.clearTimeout(restoreTimer);
  }, [tripDraftStorageKey]);

  useEffect(() => {
    if (!tripDraftStorageKey || !draftHydratedRef.current) {
      return;
    }

    const storedDraft = writeStoredDraft<TripDetailsDraft>(tripDraftStorageKey, {
      zone,
      dailyKm,
      totalKm,
      cargoPreset,
      cargoAssistantChoiceId,
      cargoAssistantInput,
      minCargoVolumeL,
      showCargoAdvanced,
      requiresSeatsFoldFlat,
    });

    if (!storedDraft) {
      return;
    }

    const saveTimer = window.setTimeout(() => {
      setDraftSavedAt(storedDraft.savedAt);
    }, 0);

    return () => window.clearTimeout(saveTimer);
  }, [
    cargoAssistantChoiceId,
    cargoAssistantInput,
    cargoPreset,
    dailyKm,
    minCargoVolumeL,
    requiresSeatsFoldFlat,
    showCargoAdvanced,
    totalKm,
    tripDraftStorageKey,
    zone,
  ]);

  if (!user) return null;
  const formattedDraftSavedAt = formatSavedAt(draftSavedAt);

  const buildBaseParams = () => {
    const params = new URLSearchParams();
    if (pickup.trim()) params.set('city', pickup.trim());
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    params.set('driver', driverMode);
    return params;
  };

  const onBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate('/rentee/dashboard');
  };

  const onSkip = () => {
    if (tripDraftStorageKey) {
      clearStoredDraft(tripDraftStorageKey);
      setDraftRestored(false);
      setDraftSavedAt(null);
    }

    const params = buildBaseParams();
    params.set('tripDetails', 'skipped');
    navigate(`/rentee/search?${params.toString()}`);
  };

  const onContinue = () => {
    if (!zone) {
      setZoneError('Choose where you expect to drive so we can match the right cars.');
      return;
    }

    const params = buildBaseParams();
    params.set('zone', zone);
    params.set('dailyKm', String(dailyKm));

    const parsedTotal = Number.parseInt(totalKm, 10);
    if (!Number.isNaN(parsedTotal) && parsedTotal > 0) {
      params.set('totalKm', String(parsedTotal));
    }
    if (cargoPreset) params.set('cargoPreset', cargoPreset);
    if (typeof minCargoVolumeL === 'number') params.set('minCargoL', String(minCargoVolumeL));
    if (requiresSeatsFoldFlat) params.set('seatsFlat', '1');

    if (tripDraftStorageKey) {
      clearStoredDraft(tripDraftStorageKey);
      setDraftRestored(false);
      setDraftSavedAt(null);
    }

    navigate(`/rentee/search?${params.toString()}`);
  };

  const onPresetSelect = (value: number) => setDailyKm(clampKm(value));
  const onKmSlide = (event: ChangeEvent<HTMLInputElement>) => setDailyKm(clampKm(Number(event.target.value)));
  const onTotalKmChange = (event: ChangeEvent<HTMLInputElement>) => {
    setTotalKm(event.target.value.replace(/[^\d]/g, ''));
  };

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply" style={{ backgroundImage: NOISE_TEXTURE }} />

      <div className="relative z-20 pb-36">
        <section className="mx-auto w-[min(100%,980px)] px-4 pb-10 pt-8 sm:px-6 sm:pt-10">
          <div className="mb-6 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-full border border-[#2C2F33]/18 bg-white/80 px-4 py-2.5 text-sm font-medium text-[#121417] transition hover:border-[#121417] hover:bg-white"
            >
              <ArrowLeft className="size-4" />
              Back
            </button>
            <Link to="/rentee/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.14em] text-[#121417]">
              <Car className="size-5" />
              ROADEO
            </Link>
          </div>

          {isPreparing ? (
            <FilterSkeleton />
          ) : (
            <div className="trip-filter-shell space-y-6">
              <article className="trip-filter-item rounded-[2.2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-6 shadow-[0_22px_54px_rgba(18,20,23,0.08)] sm:p-7">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <p className="text-xs uppercase tracking-[0.14em] text-[#2C2F33]/66">Step 2 of 3</p>
                  <p className="text-xs text-[#2C2F33]/62">Trip Details</p>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#2C2F33]/10">
                  <div className="h-full rounded-full bg-[#D85C2F] transition-all duration-500" style={{ width: `${progressPct}%` }} />
                </div>

                <h1 className="mt-6 text-3xl font-semibold leading-tight sm:text-4xl">
                  Tell us about your trip
                </h1>
                <p className="mt-3 max-w-2xl text-sm text-[#2C2F33]/74 sm:text-base">
                  Helps us show cars that fit your route and rules. Takes ~30 seconds.
                </p>
                <div className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-full border border-[#D85C2F]/24 bg-white px-3 py-2 text-xs font-semibold text-[#121417]">
                  <span className="rounded-full bg-[#D85C2F]/12 px-2.5 py-1 text-[#D85C2F]">
                    {draftRestored ? 'Draft restored' : 'Autosaves locally'}
                  </span>
                  <span>
                    {formattedDraftSavedAt
                      ? `Last saved at ${formattedDraftSavedAt}`
                      : 'Trip choices stay on this device if your connection drops.'}
                  </span>
                </div>

                <div className="mt-6 flex flex-wrap gap-2">
                  <SummaryPill icon={MapPin} label={`Pickup: ${pickup}`} />
                  <SummaryPill icon={CalendarRange} label={formatDateWindow(fromDate, toDate)} />
                  <SummaryPill icon={Car} label={driverModeLabel(driverMode)} />
                  {cargoPreset && <SummaryPill icon={ShoppingBag} label={cargoPresetLabel(cargoPreset)} />}
                  {typeof minCargoVolumeL === 'number' && (
                    <SummaryPill icon={ShoppingBag} label={`Cargo >= ${minCargoVolumeL}L`} />
                  )}
                  {requiresSeatsFoldFlat && <SummaryPill icon={ShoppingBag} label="Seats fold flat" />}
                </div>
              </article>

              <article className="trip-filter-item rounded-[2.2rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_48px_rgba(18,20,23,0.08)] sm:p-7">
                <h2 className="text-2xl font-semibold leading-tight">Where will you be driving?</h2>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  {ZONE_OPTIONS.map((option) => {
                    const selected = zone === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => {
                          setZone(option.value);
                          setZoneError('');
                        }}
                        className={`min-h-24 rounded-3xl border p-4 text-left transition duration-300 ${
                          selected
                            ? 'border-[#D85C2F]/45 bg-[#D85C2F]/12 shadow-[0_10px_28px_rgba(216,92,47,0.2)]'
                            : 'border-[#2C2F33]/14 bg-[#FFF7EF] hover:border-[#D85C2F]/34'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-sm font-semibold text-[#121417]">{option.title}</span>
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full border ${
                              selected
                                ? 'border-[#D85C2F] bg-[#D85C2F] text-white'
                                : 'border-[#2C2F33]/25 bg-white text-transparent'
                            }`}
                            aria-hidden="true"
                          >
                            <Check className="size-3.5" />
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-[#2C2F33]/68">{option.copy}</p>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-4 text-sm text-[#2C2F33]/72">
                  Some listings restrict out-of-province travel - we&rsquo;ll filter those out.
                </p>
                {zoneError && <p className="mt-3 text-sm text-[#B3421F]">{zoneError}</p>}
              </article>

              <article className="trip-filter-item rounded-[2.2rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_48px_rgba(18,20,23,0.08)] sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-2xl font-semibold leading-tight">Estimated daily distance</h2>
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#D85C2F]/28 bg-[#D85C2F]/12 px-3 py-1.5 text-sm font-semibold text-[#D85C2F]">
                    <Gauge className="size-4" />
                    {dailyKm} km/day
                  </div>
                </div>

                <div className="mt-6 rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] px-4 py-5">
                  <input
                    aria-label="Estimated daily distance in kilometers"
                    type="range"
                    min={50}
                    max={500}
                    step={10}
                    value={dailyKm}
                    onChange={onKmSlide}
                    className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[#2C2F33]/12 accent-[#D85C2F]"
                  />
                  <div className="mt-2 flex items-center justify-between text-xs text-[#2C2F33]/62">
                    <span>50 km/day</span>
                    <span>500 km/day</span>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  {KM_PRESETS.map((preset) => {
                    const selected = activePreset === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => onPresetSelect(preset.value)}
                        className={presetCardClass(selected)}
                      >
                        <p className="text-sm font-semibold text-[#121417]">{preset.label}</p>
                        <p className="mt-1 text-xs text-[#2C2F33]/68">{preset.helper}</p>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-4 text-sm text-[#2C2F33]/72">
                  Many listings include 200 km/day. Extra distance may incur a fee.
                </p>
              </article>

              <article className="trip-filter-item rounded-[2.2rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_48px_rgba(18,20,23,0.08)] sm:p-7">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="size-5 text-[#D85C2F]" />
                  <h2 className="text-2xl font-semibold leading-tight">What are you bringing?</h2>
                </div>
                <div className="mt-5">
                  <CargoAssistantField
                    filters={{
                      cargoPreset,
                      minCargoVolumeL,
                      requiresSeatsFoldFlat,
                    }}
                    onFiltersChange={(filters) => {
                      setCargoPreset(filters.cargoPreset ?? null);
                      setMinCargoVolumeL(filters.minCargoVolumeL ?? null);
                      setRequiresSeatsFoldFlat(filters.requiresSeatsFoldFlat === true);
                    }}
                    choiceId={cargoAssistantChoiceId}
                    onChoiceIdChange={setCargoAssistantChoiceId}
                    inputValue={cargoAssistantInput}
                    onInputValueChange={setCargoAssistantInput}
                    title="Cargo assistant"
                    applyLabel="Apply cargo filter"
                    description="Choose a common load or describe what you need to move. We'll convert it into the exact cargo filters Roadeo already uses."
                  />
                </div>

                <div className="mt-5 rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-3">
                  <button
                    type="button"
                    onClick={() => setShowCargoAdvanced((prev) => !prev)}
                    className="flex w-full items-center justify-between rounded-2xl border border-transparent px-2.5 py-2 text-left transition-colors hover:border-[#D85C2F]/25 hover:bg-white/70"
                  >
                    <div>
                      <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#121417]">
                        Fine-tune exact cargo filters
                        <span className="rounded-full border border-[#2C2F33]/12 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#2C2F33]/58">
                          Optional
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-[#2C2F33]/66">
                        Adjust the exact preset, liters, or fold-flat rule after the assistant maps your request.
                      </p>
                    </div>
                    <ChevronDown
                      className={`size-4 text-[#2C2F33]/72 transition-transform duration-300 ${showCargoAdvanced ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {showCargoAdvanced && (
                    <>
                      <div className="mt-2 grid gap-3 sm:grid-cols-3">
                        {CARGO_PRESET_OPTIONS.map((preset) => {
                          const selected = cargoPreset === preset.preset;
                          return (
                            <button
                              key={preset.preset}
                              type="button"
                              onClick={() =>
                                setCargoPreset((prev) =>
                                  prev === preset.preset ? null : preset.preset,
                                )
                              }
                              className={presetCardClass(selected)}
                            >
                              <p className="text-sm font-semibold text-[#121417]">{preset.label}</p>
                              <p className="mt-1 text-xs text-[#2C2F33]/68">{preset.helper}</p>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-3 rounded-2xl border border-[#2C2F33]/12 bg-white p-4">
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <p className="text-sm font-semibold text-[#121417]">Minimum cargo volume</p>
                          <span className="rounded-full border border-[#D85C2F]/35 bg-[#D85C2F]/12 px-3 py-1 text-xs font-semibold text-[#D85C2F]">
                            {typeof minCargoVolumeL === 'number' ? `${minCargoVolumeL}L` : 'No minimum'}
                          </span>
                        </div>
                        <input
                          aria-label="Minimum cargo volume in liters"
                          type="range"
                          min={200}
                          max={900}
                          step={10}
                          value={minCargoVolumeL ?? 420}
                          onChange={(event) =>
                            setMinCargoVolumeL(clampCargoVolume(Number(event.target.value)))
                          }
                          className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[#2C2F33]/12 accent-[#D85C2F]"
                        />
                        <div className="mt-2 flex items-center justify-between text-xs text-[#2C2F33]/62">
                          <span>200L</span>
                          <button
                            type="button"
                            onClick={() => setMinCargoVolumeL(null)}
                            className="font-semibold text-[#2C2F33]/72 transition-colors hover:text-[#121417]"
                          >
                            No minimum
                          </button>
                          <span>900L</span>
                        </div>
                      </div>

                      <div className="mt-3 rounded-2xl border border-[#2C2F33]/12 bg-white p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#2C2F33]/62">Quick guide</p>
                        <div className="mt-3 grid gap-2 text-sm text-[#2C2F33]/78 sm:grid-cols-3">
                          <p><span className="font-semibold text-[#121417]">Around 300L:</span> 1-2 carry-ons</p>
                          <p><span className="font-semibold text-[#121417]">Around 450L:</span> 3 large suitcases</p>
                          <p><span className="font-semibold text-[#121417]">600L+:</span> stroller plus bags</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setRequiresSeatsFoldFlat((prev) => !prev)}
                        className={`mt-3 inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold transition duration-300 ${
                          requiresSeatsFoldFlat
                            ? 'scale-[1.01] border-[#D85C2F]/45 bg-[#D85C2F]/10 text-[#D85C2F] shadow-[0_12px_24px_rgba(216,92,47,0.16)]'
                            : 'border-[#2C2F33]/14 bg-white text-[#121417] hover:border-[#D85C2F]/32 hover:bg-[#FFF7EF]'
                        }`}
                      >
                        Seats fold flat
                      </button>
                    </>
                  )}
                </div>

                <p className="mt-3 text-sm text-[#2C2F33]/72">Based on owner-provided trunk dimensions.</p>
              </article>

              <article className="trip-filter-item rounded-[2.2rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_48px_rgba(18,20,23,0.08)] sm:p-7">
                <div className="flex items-center gap-2">
                  <Route className="size-5 text-[#D85C2F]" />
                  <h2 className="text-2xl font-semibold leading-tight">Total trip distance (optional)</h2>
                </div>
                <div className="mt-5 rounded-3xl border border-[#2C2F33]/12 bg-[#FFF7EF] p-4">
                  <label className="block">
                    <span className="mb-2 block text-xs uppercase tracking-[0.12em] text-[#2C2F33]/68">
                      Total trip distance (optional)
                    </span>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={totalKm}
                        onChange={onTotalKmChange}
                        placeholder="e.g., 800 km total"
                        className="h-12 w-full rounded-2xl border border-[#2C2F33]/14 bg-white px-4 pr-14 text-sm text-[#121417] outline-none transition placeholder:text-[#2C2F33]/45 focus:border-[#D85C2F]/45"
                      />
                      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-[#2C2F33]/56">
                        km
                      </span>
                    </div>
                  </label>
                  <p className="mt-3 text-sm text-[#2C2F33]/70">
                    Helps owners understand overall wear. Not required.
                  </p>
                </div>
              </article>
            </div>
          )}
        </section>

        <div className="trip-filter-footer fixed inset-x-0 bottom-0 z-40 border-t border-[#2C2F33]/12 bg-[#F4EFE8]/92 backdrop-blur-xl">
          <div className="mx-auto flex w-[min(100%,980px)] flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <p className="text-xs text-[#2C2F33]/66">
                {draftRestored
                  ? 'Draft restored from this device.'
                  : 'Draft saves locally while you adjust trip needs.'}
              </p>
              <div className="flex items-center gap-2">
              <MagneticActionButton tone="ghost" onClick={onBack}>
                Back
              </MagneticActionButton>
              <MagneticActionButton tone="ghost" onClick={onSkip}>
                Skip for now
              </MagneticActionButton>
              </div>
            </div>
            <MagneticActionButton tone="primary" onClick={onContinue} className="w-full sm:w-auto">
              Show Matching Cars
            </MagneticActionButton>
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryPill({
  icon: Icon,
  label,
}: {
  icon: LucideIcon;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[#2C2F33]/14 bg-white px-3 py-2 text-xs font-medium text-[#121417]">
      <Icon className="size-3.5 text-[#D85C2F]" />
      {label}
    </span>
  );
}

function FilterSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="rounded-[2.2rem] border border-[#2C2F33]/10 bg-[#FFF7EF] p-7">
        <div className="h-3 w-24 rounded bg-[#2C2F33]/12" />
        <div className="mt-3 h-2 w-full rounded bg-[#2C2F33]/10" />
        <div className="mt-6 h-8 w-64 rounded bg-[#2C2F33]/12" />
        <div className="mt-3 h-4 w-80 rounded bg-[#2C2F33]/10" />
        <div className="mt-6 flex gap-2">
          <div className="h-8 w-36 rounded-full bg-[#2C2F33]/10" />
          <div className="h-8 w-32 rounded-full bg-[#2C2F33]/10" />
          <div className="h-8 w-28 rounded-full bg-[#2C2F33]/10" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-28 rounded-3xl border border-[#2C2F33]/10 bg-white" />
        <div className="h-28 rounded-3xl border border-[#2C2F33]/10 bg-white" />
        <div className="h-28 rounded-3xl border border-[#2C2F33]/10 bg-white" />
        <div className="h-28 rounded-3xl border border-[#2C2F33]/10 bg-white" />
      </div>

      <div className="rounded-[2.2rem] border border-[#2C2F33]/10 bg-white p-7">
        <div className="h-7 w-72 rounded bg-[#2C2F33]/12" />
        <div className="mt-5 h-16 rounded-3xl bg-[#2C2F33]/10" />
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="h-16 rounded-3xl bg-[#2C2F33]/10" />
          <div className="h-16 rounded-3xl bg-[#2C2F33]/10" />
          <div className="h-16 rounded-3xl bg-[#2C2F33]/10" />
        </div>
      </div>
    </div>
  );
}

function MagneticActionButton({
  tone,
  onClick,
  children,
  className = '',
}: {
  tone: 'primary' | 'ghost';
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  const baseTone =
    tone === 'primary'
      ? 'border border-[#D85C2F] bg-[#D85C2F] text-white hover:border-[#121417] hover:bg-[#121417]'
      : 'border border-[#2C2F33]/16 bg-white text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold tracking-wide transition-colors duration-200 active:scale-[0.98] ${baseTone} ${className}`}
    >
      {children}
    </button>
  );
}
