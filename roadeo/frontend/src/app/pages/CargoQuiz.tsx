import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarRange, Car, ChevronDown, MapPin, ShoppingBag, Sparkles } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CargoAssistantField, type CargoAssistantChoiceId } from '../components/CargoAssistantField';
import { useAuth } from '../context/authShared';
import type { CargoPreset } from '../types';
import { CARGO_PRESET_OPTIONS, cargoPresetLabel } from '../utils/cargoFit';
import { formatDateOnlyRange } from '../utils/dateOnly';

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

function clampCargoVolume(value: number): number {
  return Math.min(900, Math.max(200, value));
}

function formatDateWindow(fromDate?: string | null, toDate?: string | null): string {
  if (!fromDate || !toDate) return 'Flexible dates';

  try {
    return formatDateOnlyRange(fromDate, toDate);
  } catch {
    return 'Flexible dates';
  }
}

function driverModeLabel(mode?: string | null): string {
  return mode === 'with' ? 'With driver' : 'Without driver';
}

function hasCargoFilters(
  cargoPreset: CargoPreset | null,
  minCargoVolumeL: number | null,
  requiresSeatsFoldFlat: boolean,
): boolean {
  return Boolean(cargoPreset || minCargoVolumeL || requiresSeatsFoldFlat);
}

function presetCardClass(selected: boolean): string {
  return `rounded-3xl border px-4 py-3 text-left transition duration-300 ${
    selected
      ? 'scale-[1.01] border-[#D85C2F]/45 bg-[#D85C2F]/10 shadow-[0_12px_24px_rgba(216,92,47,0.16)]'
      : 'border-[#2C2F33]/12 bg-white hover:border-[#D85C2F]/32'
  }`;
}

export function CargoQuiz() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAuthReady } = useAuth();

  const [cargoPreset, setCargoPreset] = useState<CargoPreset | null>(null);
  const [cargoAssistantChoiceId, setCargoAssistantChoiceId] = useState<CargoAssistantChoiceId | null>(null);
  const [cargoAssistantInput, setCargoAssistantInput] = useState('');
  const [minCargoVolumeL, setMinCargoVolumeL] = useState<number | null>(null);
  const [requiresSeatsFoldFlat, setRequiresSeatsFoldFlat] = useState(false);
  const [showCargoAdvanced, setShowCargoAdvanced] = useState(false);

  useEffect(() => {
    if (!isAuthReady) return;
    if (!user) navigate('/login?mode=rent');
  }, [isAuthReady, navigate, user]);

  const pickup = useMemo(
    () => searchParams.get('city')?.trim() || searchParams.get('pickup')?.trim() || 'Calgary',
    [searchParams],
  );
  const fromDate = useMemo(() => searchParams.get('from'), [searchParams]);
  const toDate = useMemo(() => searchParams.get('to'), [searchParams]);
  const driverMode = useMemo(() => searchParams.get('driver'), [searchParams]);

  const cargoFiltersActive = hasCargoFilters(cargoPreset, minCargoVolumeL, requiresSeatsFoldFlat);

  const onBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }

    navigate('/rentee/dashboard');
  };

  const buildSearchParams = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('cargoPreset');
    params.delete('minCargoL');
    params.delete('seatsFlat');

    if (cargoPreset) params.set('cargoPreset', cargoPreset);
    if (typeof minCargoVolumeL === 'number') params.set('minCargoL', String(minCargoVolumeL));
    if (requiresSeatsFoldFlat) params.set('seatsFlat', '1');

    return params;
  };

  const onSkip = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('cargoPreset');
    params.delete('minCargoL');
    params.delete('seatsFlat');
    navigate(`/rentee/search?${params.toString()}`);
  };

  const onContinue = () => {
    if (!cargoFiltersActive) return;
    navigate(`/rentee/search?${buildSearchParams().toString()}`);
  };

  if (!user) return null;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]">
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

          <div className="space-y-6">
            <article className="rounded-[2.2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-6 shadow-[0_22px_54px_rgba(18,20,23,0.08)] sm:p-7">
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="text-xs uppercase tracking-[0.14em] text-[#2C2F33]/66">Guided cargo match</p>
                <p className="text-xs text-[#2C2F33]/62">Same assistant as search filters</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D85C2F]/12">
                  <ShoppingBag className="size-6 text-[#D85C2F]" />
                </div>
                <div>
                  <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">Cargo assistant</h1>
                  <p className="mt-1 text-sm text-[#2C2F33]/72">
                    Pick what you&apos;re hauling or describe it in your own words. We&apos;ll map it to the exact cargo filters Roadeo already uses.
                  </p>
                </div>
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

            <article className="rounded-[2.2rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_48px_rgba(18,20,23,0.08)] sm:p-7">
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
                              setCargoPreset((prev) => (prev === preset.preset ? null : preset.preset))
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
                        onChange={(event) => setMinCargoVolumeL(clampCargoVolume(Number(event.target.value)))}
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
            </article>
          </div>
        </section>

        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#2C2F33]/12 bg-[#F4EFE8]/92 backdrop-blur-xl">
          <div className="mx-auto flex w-[min(100%,980px)] flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-col gap-1">
              <p className="text-xs uppercase tracking-[0.12em] text-[#2C2F33]/58">Cargo quiz</p>
              <p className="text-sm text-[#2C2F33]/66">
                {cargoFiltersActive
                  ? 'Your cargo filters are ready to search with.'
                  : 'Apply a cargo filter above, or skip this step if you do not need it.'}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={onSkip}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/16 bg-white px-5 text-sm font-semibold text-[#121417] transition hover:border-[#121417] hover:bg-[#121417] hover:text-white"
              >
                Skip for now
              </button>
              <button
                type="button"
                onClick={onContinue}
                disabled={!cargoFiltersActive}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition hover:border-[#121417] hover:bg-[#121417] disabled:cursor-not-allowed disabled:border-[#2C2F33]/18 disabled:bg-[#2C2F33]/14 disabled:text-[#2C2F33]/44"
              >
                <Sparkles className="size-4" />
                Show Matching Cars
              </button>
            </div>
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
  icon: typeof MapPin;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[#2C2F33]/14 bg-white px-3 py-2 text-xs font-medium text-[#121417]">
      <Icon className="size-3.5 text-[#D85C2F]" />
      {label}
    </span>
  );
}
