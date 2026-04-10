import { describe, expect, it } from "vitest";
import {
  cargoPresetLabel,
  hasActiveCargoFilters,
  getCargoPresetConfig,
  inferCargoSpecsFromCar,
  sanitizeCargoSpecs,
  deriveCargoPresetsForCar,
  evaluateCargoFit,
  CARGO_CONFIDENCE_TEXT,
} from "./cargoFit";

// ─── cargoPresetLabel ─────────────────────────────────────────────────────────

describe("cargoPresetLabel", () => {
  it("returns label for carry_on_2", () => {
    expect(cargoPresetLabel("carry_on_2")).toBe("Fits 2 carry-ons");
  });

  it("returns label for suitcase_large_3", () => {
    expect(cargoPresetLabel("suitcase_large_3")).toBe("Fits 3 large suitcases");
  });

  it("returns label for stroller", () => {
    expect(cargoPresetLabel("stroller")).toBe("Fits stroller");
  });

  it("returns fallback for null", () => {
    expect(cargoPresetLabel(null)).toBe("Cargo preset");
  });

  it("returns fallback for undefined", () => {
    expect(cargoPresetLabel(undefined)).toBe("Cargo preset");
  });
});

// ─── hasActiveCargoFilters ────────────────────────────────────────────────────

describe("hasActiveCargoFilters", () => {
  it("returns false when all fields are absent", () => {
    expect(hasActiveCargoFilters({})).toBe(false);
  });

  it("returns false when cargoPreset is null", () => {
    expect(hasActiveCargoFilters({ cargoPreset: null })).toBe(false);
  });

  it("returns false when minCargoVolumeL is 0", () => {
    expect(hasActiveCargoFilters({ minCargoVolumeL: 0 })).toBe(false);
  });

  it("returns false when minCargoVolumeL is null", () => {
    expect(hasActiveCargoFilters({ minCargoVolumeL: null })).toBe(false);
  });

  it("returns false when requiresSeatsFoldFlat is false", () => {
    expect(hasActiveCargoFilters({ requiresSeatsFoldFlat: false })).toBe(false);
  });

  it("returns true when cargoPreset is set", () => {
    expect(hasActiveCargoFilters({ cargoPreset: "carry_on_2" })).toBe(true);
  });

  it("returns true when minCargoVolumeL is positive", () => {
    expect(hasActiveCargoFilters({ minCargoVolumeL: 300 })).toBe(true);
  });

  it("returns true when requiresSeatsFoldFlat is true", () => {
    expect(hasActiveCargoFilters({ requiresSeatsFoldFlat: true })).toBe(true);
  });
});

// ─── getCargoPresetConfig ─────────────────────────────────────────────────────

describe("getCargoPresetConfig", () => {
  it("returns the config for a known preset", () => {
    const config = getCargoPresetConfig("carry_on_2");
    expect(config?.preset).toBe("carry_on_2");
    expect(config?.requirements.minCargoVolumeL).toBe(280);
  });

  it("returns undefined for null", () => {
    expect(getCargoPresetConfig(null)).toBeUndefined();
  });

  it("returns undefined for undefined", () => {
    expect(getCargoPresetConfig(undefined)).toBeUndefined();
  });
});

// ─── inferCargoSpecsFromCar ───────────────────────────────────────────────────

describe("inferCargoSpecsFromCar", () => {
  it("infers van specs for Chrysler Pacifica", () => {
    const specs = inferCargoSpecsFromCar({ make: "Chrysler", model: "Pacifica", seats: 7 });
    expect(specs.cargoVolumeL).toBe(900);
    expect(specs.seatsFoldFlat).toBe(true);
  });

  it("infers van specs for Honda Odyssey", () => {
    const specs = inferCargoSpecsFromCar({ make: "Honda", model: "Odyssey", seats: 8 });
    expect(specs.cargoVolumeL).toBe(900);
  });

  it("infers van specs for Toyota Sienna", () => {
    const specs = inferCargoSpecsFromCar({ make: "Toyota", model: "Sienna", seats: 8 });
    expect(specs.cargoVolumeL).toBe(900);
  });

  it("infers truck specs for Ford F-150", () => {
    const specs = inferCargoSpecsFromCar({ make: "Ford", model: "F-150", seats: 5 });
    expect(specs.cargoVolumeL).toBe(760);
    expect(specs.seatsFoldFlat).toBe(true);
  });

  it("infers truck specs for Chevrolet Silverado", () => {
    const specs = inferCargoSpecsFromCar({ make: "Chevrolet", model: "Silverado", seats: 5 });
    expect(specs.cargoVolumeL).toBe(760);
  });

  it("infers large SUV specs for Toyota RAV4", () => {
    const specs = inferCargoSpecsFromCar({ make: "Toyota", model: "RAV4", seats: 5 });
    expect(specs.cargoVolumeL).toBe(560);
    expect(specs.seatsFoldFlat).toBe(true);
  });

  it("infers large SUV specs for a 7-seat car by seat count alone", () => {
    const specs = inferCargoSpecsFromCar({ make: "Generic", model: "Unknown", seats: 7 });
    expect(specs.cargoVolumeL).toBe(560);
  });

  it("returns default sedan specs for an unrecognized car", () => {
    const specs = inferCargoSpecsFromCar({ make: "Generic", model: "Sedan", seats: 5 });
    expect(specs.cargoVolumeL).toBe(430);
    expect(specs.seatsFoldFlat).toBe(false);
  });

  it("is case-insensitive when matching model names", () => {
    const lower = inferCargoSpecsFromCar({ make: "toyota", model: "rav4", seats: 5 });
    const upper = inferCargoSpecsFromCar({ make: "TOYOTA", model: "RAV4", seats: 5 });
    expect(lower.cargoVolumeL).toBe(upper.cargoVolumeL);
  });
});

// ─── sanitizeCargoSpecs ───────────────────────────────────────────────────────

describe("sanitizeCargoSpecs", () => {
  const validSpecs = {
    cargoVolumeL: 500,
    trunkDepthCm: 90,
    trunkWidthCm: 110,
    trunkHeightCm: 55,
    seatsFoldFlat: true,
  };

  it("passes valid specs through unchanged", () => {
    expect(sanitizeCargoSpecs(validSpecs)).toEqual(validSpecs);
  });

  it("clamps cargoVolumeL to minimum (120)", () => {
    expect(sanitizeCargoSpecs({ ...validSpecs, cargoVolumeL: 50 }).cargoVolumeL).toBe(120);
  });

  it("clamps cargoVolumeL to maximum (1200)", () => {
    expect(sanitizeCargoSpecs({ ...validSpecs, cargoVolumeL: 9999 }).cargoVolumeL).toBe(1200);
  });

  it("clamps trunk dimensions to minimum (40)", () => {
    const specs = sanitizeCargoSpecs({ ...validSpecs, trunkDepthCm: 10, trunkWidthCm: 5, trunkHeightCm: 1 });
    expect(specs.trunkDepthCm).toBe(40);
    expect(specs.trunkWidthCm).toBe(40);
    expect(specs.trunkHeightCm).toBe(40);
  });

  it("clamps trunk dimensions to maximum (240)", () => {
    const specs = sanitizeCargoSpecs({ ...validSpecs, trunkDepthCm: 999, trunkWidthCm: 999, trunkHeightCm: 999 });
    expect(specs.trunkDepthCm).toBe(240);
    expect(specs.trunkWidthCm).toBe(240);
    expect(specs.trunkHeightCm).toBe(240);
  });

  it("falls back to default for non-positive cargoVolumeL", () => {
    const result = sanitizeCargoSpecs({ ...validSpecs, cargoVolumeL: 0 });
    expect(result.cargoVolumeL).toBe(420); // default
  });

  it("falls back to default for NaN values", () => {
    const result = sanitizeCargoSpecs({ ...validSpecs, cargoVolumeL: NaN });
    expect(result.cargoVolumeL).toBe(420);
  });

  it("preserves seatsFoldFlat boolean false", () => {
    expect(sanitizeCargoSpecs({ ...validSpecs, seatsFoldFlat: false }).seatsFoldFlat).toBe(false);
  });

  it("falls back to default seatsFoldFlat when value is not a boolean", () => {
    const result = sanitizeCargoSpecs({ cargoVolumeL: 500, trunkDepthCm: 90, trunkWidthCm: 110, trunkHeightCm: 55 });
    expect(result.seatsFoldFlat).toBe(false); // default
  });

  it("uses the provided fallback instead of the built-in default", () => {
    const fallback = { cargoVolumeL: 999, trunkDepthCm: 99, trunkWidthCm: 99, trunkHeightCm: 99, seatsFoldFlat: true };
    const result = sanitizeCargoSpecs({}, fallback);
    expect(result).toEqual(fallback);
  });
});

// ─── deriveCargoPresetsForCar ─────────────────────────────────────────────────

describe("deriveCargoPresetsForCar", () => {
  it("returns all three presets for a spacious car", () => {
    const presets = deriveCargoPresetsForCar({
      cargoVolumeL: 600,
      trunkDepthCm: 100,
      trunkWidthCm: 120,
      trunkHeightCm: 60,
    });
    expect(presets).toContain("carry_on_2");
    expect(presets).toContain("suitcase_large_3");
    expect(presets).toContain("stroller");
  });

  it("returns only carry_on_2 for a small car", () => {
    const presets = deriveCargoPresetsForCar({
      cargoVolumeL: 290,
      trunkDepthCm: 65,
      trunkWidthCm: 92,
      trunkHeightCm: 41,
    });
    expect(presets).toEqual(["carry_on_2"]);
  });

  it("returns an empty array when the car does not meet any preset", () => {
    const presets = deriveCargoPresetsForCar({
      cargoVolumeL: 120,
      trunkDepthCm: 40,
      trunkWidthCm: 40,
      trunkHeightCm: 40,
    });
    expect(presets).toEqual([]);
  });
});

// ─── evaluateCargoFit ─────────────────────────────────────────────────────────

describe("evaluateCargoFit", () => {
  const spaciousCar = {
    cargoVolumeL: 600,
    trunkDepthCm: 100,
    trunkWidthCm: 120,
    trunkHeightCm: 60,
    seatsFoldFlat: true,
  };

  const smallCar = {
    cargoVolumeL: 200,
    trunkDepthCm: 55,
    trunkWidthCm: 80,
    trunkHeightCm: 42,
    seatsFoldFlat: false,
  };

  it("returns match with no reasons when no filters are active", () => {
    const result = evaluateCargoFit(spaciousCar, {});
    expect(result.status).toBe("match");
    expect(result.reasons).toHaveLength(0);
    expect(result.confidenceText).toBe(CARGO_CONFIDENCE_TEXT);
  });

  it("returns match when car exceeds all preset requirements", () => {
    const result = evaluateCargoFit(spaciousCar, { cargoPreset: "suitcase_large_3" });
    expect(result.status).toBe("match");
    expect(result.reasons).toHaveLength(0);
  });

  it("returns no_match when car is far below preset volume requirement", () => {
    const result = evaluateCargoFit(smallCar, { cargoPreset: "suitcase_large_3" });
    expect(result.status).toBe("no_match");
    expect(result.reasons.some((r) => r.includes("Cargo volume"))).toBe(true);
  });

  it("returns warning when car is slightly below a single preset dimension", () => {
    // Just below minDepthCm (88) for suitcase_large_3 but within 10% → warning
    const car = { ...spaciousCar, trunkDepthCm: 85 };
    const result = evaluateCargoFit(car, { cargoPreset: "suitcase_large_3" });
    expect(result.status).toBe("warning");
  });

  it("returns no_match when car is more than 10% below a dimension", () => {
    // minDepthCm for suitcase_large_3 is 88; 10% threshold is 79.2 → 70 is a hard mismatch
    const car = { ...spaciousCar, trunkDepthCm: 70 };
    const result = evaluateCargoFit(car, { cargoPreset: "suitcase_large_3" });
    expect(result.status).toBe("no_match");
  });

  it("returns no_match when requiresSeatsFoldFlat is true but car seats do not fold", () => {
    const result = evaluateCargoFit(
      { ...spaciousCar, seatsFoldFlat: false },
      { requiresSeatsFoldFlat: true },
    );
    expect(result.status).toBe("no_match");
    expect(result.reasons).toContain("Seats do not fold flat.");
  });

  it("returns match when requiresSeatsFoldFlat is true and car seats fold flat", () => {
    const result = evaluateCargoFit(spaciousCar, { requiresSeatsFoldFlat: true });
    expect(result.status).toBe("match");
  });

  it("returns no_match when minCargoVolumeL filter is not met by more than 10%", () => {
    const result = evaluateCargoFit(smallCar, { minCargoVolumeL: 400 });
    expect(result.status).toBe("no_match");
    expect(result.reasons.some((r) => r.includes("400L"))).toBe(true);
  });

  it("returns match when car exactly meets the minCargoVolumeL filter", () => {
    const result = evaluateCargoFit({ ...spaciousCar, cargoVolumeL: 400 }, { minCargoVolumeL: 400 });
    expect(result.status).toBe("match");
  });

  it("accumulates reasons from both preset and minCargoVolumeL filters", () => {
    const result = evaluateCargoFit(smallCar, {
      cargoPreset: "suitcase_large_3",
      minCargoVolumeL: 500,
    });
    expect(result.reasons.length).toBeGreaterThan(1);
  });

  it("always sets confidenceText to CARGO_CONFIDENCE_TEXT", () => {
    const match = evaluateCargoFit(spaciousCar, {});
    const noMatch = evaluateCargoFit(smallCar, { cargoPreset: "suitcase_large_3" });
    expect(match.confidenceText).toBe(CARGO_CONFIDENCE_TEXT);
    expect(noMatch.confidenceText).toBe(CARGO_CONFIDENCE_TEXT);
  });
});
