import { useMemo, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import {
  interpretCargoAssistantPrompt,
  type CargoAssistantFilters,
} from '../services/carInventoryService';
import { cargoPresetLabel } from '../utils/cargoFit';
import { cn } from './ui/utils';

export type CargoAssistantChoiceId =
  | 'light_easy'
  | 'carry_on_weekend'
  | 'large_suitcases'
  | 'stroller_baby'
  | 'outdoor_gear'
  | 'boxes_furniture';

type CargoAssistantFieldProps = {
  filters: CargoAssistantFilters;
  onFiltersChange: (filters: CargoAssistantFilters) => void;
  choiceId: CargoAssistantChoiceId | null;
  onChoiceIdChange: (value: CargoAssistantChoiceId | null) => void;
  inputValue: string;
  onInputValueChange: (value: string) => void;
  className?: string;
  title?: string;
  description?: string;
  promptLabel?: string;
  promptPlaceholder?: string;
  applyLabel?: string;
};

const CARD_HOVER_CLASS =
  'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(18,20,23,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D85C2F]/24';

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

function hasActiveCargoFilters(filters: CargoAssistantFilters): boolean {
  return Boolean(
    filters.cargoPreset || filters.minCargoVolumeL || filters.requiresSeatsFoldFlat,
  );
}

function normalizeFilters(filters: CargoAssistantFilters): CargoAssistantFilters {
  return {
    cargoPreset: filters.cargoPreset ?? null,
    minCargoVolumeL: filters.minCargoVolumeL ?? null,
    requiresSeatsFoldFlat:
      typeof filters.requiresSeatsFoldFlat === 'boolean'
        ? filters.requiresSeatsFoldFlat
        : null,
  };
}

function ActiveFilterChip({ label }: { label: string }) {
  return (
    <span className="inline-flex min-h-8 items-center rounded-full border border-[#D85C2F]/22 bg-[#FFF7EF] px-3 text-xs font-semibold text-[#121417]">
      {label}
    </span>
  );
}

export function CargoAssistantField({
  filters,
  onFiltersChange,
  choiceId,
  onChoiceIdChange,
  inputValue,
  onInputValueChange,
  className,
  title = 'Cargo assistant',
  description = "Choose a quick load or describe what you need to move. We'll map it into Roadeo's existing cargo filters.",
  promptLabel = 'Describe what you are moving',
  promptPlaceholder = 'Examples: stroller and diaper bag, 4 moving boxes, golf clubs and a cooler, desk chair plus flat-pack shelves',
  applyLabel = 'Map to cargo filters',
}: CargoAssistantFieldProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);

  const selectedChoice = useMemo(
    () =>
      choiceId
        ? CARGO_ASSISTANT_CHOICES.find((choice) => choice.id === choiceId) ?? null
        : null,
    [choiceId],
  );

  const prompt = useMemo(() => {
    const parts = [selectedChoice?.prompt, inputValue.trim()].filter(
      (part): part is string => Boolean(part && part.trim()),
    );
    return parts.join(' ');
  }, [inputValue, selectedChoice]);

  const filtersActive = hasActiveCargoFilters(filters);

  const handleApply = async () => {
    if (!prompt.trim()) {
      setStatus('error');
      setSummary(null);
      setMessage('Pick a cargo option or describe what you need to move first.');
      return;
    }

    setStatus('loading');
    setMessage(null);
    setSummary(null);

    try {
      const result = await interpretCargoAssistantPrompt(prompt);

      if (!result.valid) {
        setStatus('error');
        setSummary(null);
        setMessage(result.message);
        return;
      }

      onFiltersChange(normalizeFilters(result.filters));
      setStatus('success');
      setSummary(result.summary ?? null);
      setMessage(result.message || 'Applied suggested cargo filters.');
    } catch (error) {
      setStatus('error');
      setSummary(null);
      setMessage(
        error instanceof Error && error.message.trim()
          ? error.message
          : 'Could not interpret that cargo request right now.',
      );
    }
  };

  const handleClearPrompt = () => {
    onChoiceIdChange(null);
    onInputValueChange('');
    setStatus('idle');
    setSummary(null);
    setMessage(null);
  };

  const handleChoiceToggle = (nextChoiceId: CargoAssistantChoiceId) => {
    onChoiceIdChange(choiceId === nextChoiceId ? null : nextChoiceId);
    setStatus('idle');
    setSummary(null);
    setMessage(null);
  };

  const handleInputChange = (value: string) => {
    onInputValueChange(value);
    setStatus('idle');
    setSummary(null);
    setMessage(null);
  };

  const handleClearFilters = () => {
    onFiltersChange({
      cargoPreset: null,
      minCargoVolumeL: null,
      requiresSeatsFoldFlat: null,
    });
    setStatus('idle');
    setSummary(null);
    setMessage(null);
  };

  return (
    <div
      className={cn(
        'rounded-[1.9rem] border border-[#D85C2F]/18 bg-white p-4 shadow-[0_14px_32px_rgba(18,20,23,0.06)]',
        className,
      )}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-lg font-semibold text-[#121417]">{title}</p>
          <p className="mt-1 text-sm text-[#2C2F33]/68">{description}</p>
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
            onClick={() => handleChoiceToggle(choice.id)}
            className={cn(
              'rounded-[1.5rem] border p-4 text-left',
              choiceId === choice.id
                ? 'border-[#D85C2F]/45 bg-[#FFF7EF] shadow-[0_16px_34px_rgba(216,92,47,0.12)]'
                : 'border-[#2C2F33]/12 bg-[#FCFAF7]',
              CARD_HOVER_CLASS,
            )}
          >
            <span
              className={cn(
                'inline-flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold',
                choice.badgeClass,
              )}
            >
              {choice.badge}
            </span>
            <p className="mt-3 text-base font-semibold text-[#121417]">{choice.title}</p>
            <p className="mt-1 text-sm text-[#2C2F33]/62">{choice.helper}</p>
          </button>
        ))}
      </div>

      <div className="mt-4">
        <label htmlFor="cargo-assistant-input" className="text-sm font-semibold text-[#121417]">
          {promptLabel}
        </label>
        <textarea
          id="cargo-assistant-input"
          value={inputValue}
          onChange={(event) => handleInputChange(event.target.value)}
          placeholder={promptPlaceholder}
          rows={4}
          className="mt-2 w-full rounded-[1.35rem] border border-[#2C2F33]/14 bg-[#FCFAF7] px-4 py-3 text-sm text-[#121417] outline-none transition placeholder:text-[#2C2F33]/42 focus:border-[#D85C2F]/45 focus:ring-2 focus:ring-[#D85C2F]/12"
        />
        <p className="mt-2 text-xs text-[#2C2F33]/62">
          Irrelevant prompts get rejected so the assistant only fills real cargo filters.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleApply}
          disabled={!prompt.trim() || status === 'loading'}
          className={cn(
            'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white hover:border-[#121417] hover:bg-[#121417] disabled:cursor-not-allowed disabled:border-[#2C2F33]/18 disabled:bg-[#2C2F33]/14 disabled:text-[#2C2F33]/44',
            CARD_HOVER_CLASS,
          )}
        >
          {status === 'loading' && <RefreshCw className="size-4 animate-spin" />}
          {applyLabel}
        </button>

        {(choiceId || inputValue || status !== 'idle') && (
          <button
            type="button"
            onClick={handleClearPrompt}
            className={cn(
              'inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/16 bg-white px-5 text-sm font-semibold text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white',
              CARD_HOVER_CLASS,
            )}
          >
            Clear prompt
          </button>
        )}

        {filtersActive && (
          <button
            type="button"
            onClick={handleClearFilters}
            className={cn(
              'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#2C2F33]/16 bg-white px-5 text-sm font-semibold text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white',
              CARD_HOVER_CLASS,
            )}
          >
            <X className="size-4" />
            Clear cargo filter
          </button>
        )}
      </div>

      {message && (
        <div
          role="status"
          className={cn(
            'mt-4 rounded-[1.35rem] border px-4 py-3 text-sm',
            status === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700',
          )}
        >
          {summary && (
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.12em]">{summary}</p>
          )}
          <p>{message}</p>
        </div>
      )}

      {filtersActive && (
        <div className="mt-4 rounded-[1.35rem] border border-[#2C2F33]/12 bg-[#FCFAF7] px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#121417]">Mapped cargo filters</p>
              <p className="mt-1 text-xs text-[#2C2F33]/62">
                These are the existing filter rules the app will apply to search.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {filters.cargoPreset && <ActiveFilterChip label={cargoPresetLabel(filters.cargoPreset)} />}
              {filters.minCargoVolumeL && (
                <ActiveFilterChip label={`Cargo >= ${filters.minCargoVolumeL}L`} />
              )}
              {filters.requiresSeatsFoldFlat && (
                <ActiveFilterChip label="Seats fold flat" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
