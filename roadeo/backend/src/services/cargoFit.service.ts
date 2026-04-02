/**
 * Backend cargo-fit service — ported from the approved frontend logic in
 * roadeo/frontend/src/app/utils/cargoFit.ts. This module is the backend
 * authority for cargo compatibility evaluation, preset derivation, and
 * dimension sanitization.
 */

export type CargoPreset = 'carry_on_2' | 'suitcase_large_3' | 'stroller';

export type CargoSpecs = {
  cargoVolumeL: number;
  trunkDepthCm: number;
  trunkWidthCm: number;
  trunkHeightCm: number;
  seatsFoldFlat: boolean;
};

export type CargoFitFilters = {
  cargoPreset?: CargoPreset | null;
  minCargoVolumeL?: number | null;
  requiresSeatsFoldFlat?: boolean | null;
};

export type CargoFitStatus = 'match' | 'warning' | 'no_match';

export type CargoFitResult = {
  status: CargoFitStatus;
  reasons: string[];
  confidenceText: string;
};

type CargoPresetConfig = {
  preset: CargoPreset;
  label: string;
  helper: string;
  suggested: CargoSpecs;
  requirements: {
    minCargoVolumeL: number;
    minDepthCm: number;
    minWidthCm: number;
    minHeightCm: number;
  };
};

const DEFAULT_CARGO_SPECS: CargoSpecs = {
  cargoVolumeL: 420,
  trunkDepthCm: 92,
  trunkWidthCm: 104,
  trunkHeightCm: 50,
  seatsFoldFlat: false,
};

const MIN_CARGO_VOLUME_L = 120;
const MAX_CARGO_VOLUME_L = 1200;
const MIN_DIMENSION_CM = 40;
const MAX_DIMENSION_CM = 240;

export const CARGO_PRESETS: CargoPresetConfig[] = [
  {
    preset: 'carry_on_2',
    label: 'Fits 2 carry-ons',
    helper: 'Compact weekend luggage.',
    suggested: {
      cargoVolumeL: 300,
      trunkDepthCm: 68,
      trunkWidthCm: 94,
      trunkHeightCm: 42,
      seatsFoldFlat: false,
    },
    requirements: {
      minCargoVolumeL: 280,
      minDepthCm: 64,
      minWidthCm: 90,
      minHeightCm: 40,
    },
  },
  {
    preset: 'suitcase_large_3',
    label: 'Fits 3 large suitcases',
    helper: 'Airport-ready for longer trips.',
    suggested: {
      cargoVolumeL: 500,
      trunkDepthCm: 94,
      trunkWidthCm: 112,
      trunkHeightCm: 56,
      seatsFoldFlat: true,
    },
    requirements: {
      minCargoVolumeL: 470,
      minDepthCm: 88,
      minWidthCm: 106,
      minHeightCm: 52,
    },
  },
  {
    preset: 'stroller',
    label: 'Fits stroller',
    helper: 'Family gear and everyday essentials.',
    suggested: {
      cargoVolumeL: 430,
      trunkDepthCm: 86,
      trunkWidthCm: 102,
      trunkHeightCm: 50,
      seatsFoldFlat: true,
    },
    requirements: {
      minCargoVolumeL: 400,
      minDepthCm: 80,
      minWidthCm: 98,
      minHeightCm: 48,
    },
  },
];

const PRESET_MAP = new Map<CargoPreset, CargoPresetConfig>(
  CARGO_PRESETS.map((entry) => [entry.preset, entry]),
);

export const CARGO_CONFIDENCE_TEXT = 'Based on owner-provided trunk dimensions.';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function cargoPresetLabel(preset?: CargoPreset | null): string {
  if (!preset) return 'Cargo preset';
  return PRESET_MAP.get(preset)?.label || 'Cargo preset';
}

export function hasActiveCargoFilters(filters: CargoFitFilters): boolean {
  return Boolean(
    filters.cargoPreset ||
      (typeof filters.minCargoVolumeL === 'number' && filters.minCargoVolumeL > 0) ||
      filters.requiresSeatsFoldFlat,
  );
}

export function getCargoPresetConfig(preset?: CargoPreset | null): CargoPresetConfig | undefined {
  if (!preset) return undefined;
  return PRESET_MAP.get(preset);
}

/**
 * Infer cargo dimensions for a car based on make/model/seats when the
 * owner has not provided explicit measurements. Gives a reasonable
 * default that downstream consumers can override with real data.
 */
export function inferCargoSpecsFromCar(car: { make: string; model: string; seats: number }): CargoSpecs {
  const fingerprint = `${car.make} ${car.model}`.toLowerCase();
  const isVan =
    fingerprint.includes('pacifica') ||
    fingerprint.includes('odyssey') ||
    fingerprint.includes('sienna');
  const isTruck =
    fingerprint.includes('f-150') ||
    fingerprint.includes('f150') ||
    fingerprint.includes('silverado');
  const isLargeSuv =
    car.seats >= 7 ||
    fingerprint.includes('suv') ||
    fingerprint.includes('telluride') ||
    fingerprint.includes('tahoe') ||
    fingerprint.includes('rav4') ||
    fingerprint.includes('sportage') ||
    fingerprint.includes('outback') ||
    fingerprint.includes('rogue') ||
    fingerprint.includes('wrangler') ||
    fingerprint.includes('cr-v') ||
    fingerprint.includes('q5');

  if (isVan) {
    return {
      cargoVolumeL: 900,
      trunkDepthCm: 124,
      trunkWidthCm: 132,
      trunkHeightCm: 64,
      seatsFoldFlat: true,
    };
  }

  if (isTruck) {
    return {
      cargoVolumeL: 760,
      trunkDepthCm: 132,
      trunkWidthCm: 140,
      trunkHeightCm: 62,
      seatsFoldFlat: true,
    };
  }

  if (isLargeSuv) {
    return {
      cargoVolumeL: 560,
      trunkDepthCm: 102,
      trunkWidthCm: 116,
      trunkHeightCm: 58,
      seatsFoldFlat: true,
    };
  }

  return {
    cargoVolumeL: 430,
    trunkDepthCm: 90,
    trunkWidthCm: 104,
    trunkHeightCm: 50,
    seatsFoldFlat: false,
  };
}

/**
 * Validate and clamp raw cargo dimensions to sane ranges.
 * Falls back to defaults for missing or invalid values.
 */
export function sanitizeCargoSpecs(specs: Partial<CargoSpecs>, fallback = DEFAULT_CARGO_SPECS): CargoSpecs {
  return {
    cargoVolumeL: isPositiveNumber(specs.cargoVolumeL)
      ? clamp(specs.cargoVolumeL, MIN_CARGO_VOLUME_L, MAX_CARGO_VOLUME_L)
      : fallback.cargoVolumeL,
    trunkDepthCm: isPositiveNumber(specs.trunkDepthCm)
      ? clamp(specs.trunkDepthCm, MIN_DIMENSION_CM, MAX_DIMENSION_CM)
      : fallback.trunkDepthCm,
    trunkWidthCm: isPositiveNumber(specs.trunkWidthCm)
      ? clamp(specs.trunkWidthCm, MIN_DIMENSION_CM, MAX_DIMENSION_CM)
      : fallback.trunkWidthCm,
    trunkHeightCm: isPositiveNumber(specs.trunkHeightCm)
      ? clamp(specs.trunkHeightCm, MIN_DIMENSION_CM, MAX_DIMENSION_CM)
      : fallback.trunkHeightCm,
    seatsFoldFlat:
      typeof specs.seatsFoldFlat === 'boolean' ? specs.seatsFoldFlat : fallback.seatsFoldFlat,
  };
}

/**
 * Derive which cargo presets a car qualifies for based on its dimensions.
 * Returns an array of matching preset identifiers.
 */
export function deriveCargoPresetsForCar(car: {
  cargoVolumeL: number;
  trunkDepthCm: number;
  trunkWidthCm: number;
  trunkHeightCm: number;
}): CargoPreset[] {
  const specs = sanitizeCargoSpecs(car);
  return CARGO_PRESETS.filter((preset) => {
    const req = preset.requirements;
    return (
      specs.cargoVolumeL >= req.minCargoVolumeL &&
      specs.trunkDepthCm >= req.minDepthCm &&
      specs.trunkWidthCm >= req.minWidthCm &&
      specs.trunkHeightCm >= req.minHeightCm
    );
  }).map((preset) => preset.preset);
}

function evaluateNumericRequirement(
  actual: number,
  required: number,
  reason: string,
  reasons: string[],
): { hardMismatch: boolean } {
  if (actual >= required) return { hardMismatch: false };
  reasons.push(reason);
  return { hardMismatch: actual < required * 0.9 };
}

/**
 * Evaluate a car against a set of cargo filters.
 * Returns a status (match/warning/no_match) with detailed reasons.
 */
export function evaluateCargoFit(
  car: {
    cargoVolumeL: number;
    trunkDepthCm: number;
    trunkWidthCm: number;
    trunkHeightCm: number;
    seatsFoldFlat: boolean;
  },
  filters: CargoFitFilters,
): CargoFitResult {
  if (!hasActiveCargoFilters(filters)) {
    return {
      status: 'match',
      reasons: [],
      confidenceText: CARGO_CONFIDENCE_TEXT,
    };
  }

  const specs = sanitizeCargoSpecs(car);
  const reasons: string[] = [];
  let hardMismatch = false;

  const presetConfig = getCargoPresetConfig(filters.cargoPreset);
  if (presetConfig) {
    hardMismatch =
      evaluateNumericRequirement(
        specs.cargoVolumeL,
        presetConfig.requirements.minCargoVolumeL,
        `Cargo volume below ${presetConfig.requirements.minCargoVolumeL}L for ${presetConfig.label.toLowerCase()}.`,
        reasons,
      ).hardMismatch || hardMismatch;
    hardMismatch =
      evaluateNumericRequirement(
        specs.trunkDepthCm,
        presetConfig.requirements.minDepthCm,
        `Trunk depth below ${presetConfig.requirements.minDepthCm} cm for ${presetConfig.label.toLowerCase()}.`,
        reasons,
      ).hardMismatch || hardMismatch;
    hardMismatch =
      evaluateNumericRequirement(
        specs.trunkWidthCm,
        presetConfig.requirements.minWidthCm,
        `Trunk width below ${presetConfig.requirements.minWidthCm} cm for ${presetConfig.label.toLowerCase()}.`,
        reasons,
      ).hardMismatch || hardMismatch;
    hardMismatch =
      evaluateNumericRequirement(
        specs.trunkHeightCm,
        presetConfig.requirements.minHeightCm,
        `Trunk height below ${presetConfig.requirements.minHeightCm} cm for ${presetConfig.label.toLowerCase()}.`,
        reasons,
      ).hardMismatch || hardMismatch;
  }

  if (isPositiveNumber(filters.minCargoVolumeL)) {
    hardMismatch =
      evaluateNumericRequirement(
        specs.cargoVolumeL,
        filters.minCargoVolumeL,
        `Cargo volume below ${filters.minCargoVolumeL}L.`,
        reasons,
      ).hardMismatch || hardMismatch;
  }

  if (filters.requiresSeatsFoldFlat && !specs.seatsFoldFlat) {
    reasons.push('Seats do not fold flat.');
    hardMismatch = true;
  }

  if (!reasons.length) {
    return {
      status: 'match',
      reasons: [],
      confidenceText: CARGO_CONFIDENCE_TEXT,
    };
  }

  return {
    status: hardMismatch ? 'no_match' : 'warning',
    reasons,
    confidenceText: CARGO_CONFIDENCE_TEXT,
  };
}
