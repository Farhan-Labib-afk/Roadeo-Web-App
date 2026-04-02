import { describe, expect, it } from 'vitest';
import {
  sanitizeCargoSpecs,
  deriveCargoPresetsForCar,
  evaluateCargoFit,
  inferCargoSpecsFromCar,
  hasActiveCargoFilters,
  cargoPresetLabel,
  CARGO_CONFIDENCE_TEXT,
} from '../services/cargoFit.service.js';

describe('cargoFit.service', () => {
  describe('sanitizeCargoSpecs', () => {
    it('clamps values to valid ranges', () => {
      const result = sanitizeCargoSpecs({
        cargoVolumeL: 50,
        trunkDepthCm: 300,
        trunkWidthCm: -10,
        trunkHeightCm: 80,
        seatsFoldFlat: true,
      });

      expect(result.cargoVolumeL).toBe(120); // clamped to MIN
      expect(result.trunkDepthCm).toBe(240); // clamped to MAX
      expect(result.trunkWidthCm).toBe(104); // negative is not positive → falls back to default
      expect(result.trunkHeightCm).toBe(80);
      expect(result.seatsFoldFlat).toBe(true);
    });

    it('falls back to defaults for missing values', () => {
      const result = sanitizeCargoSpecs({});

      expect(result.cargoVolumeL).toBe(420);
      expect(result.trunkDepthCm).toBe(92);
      expect(result.trunkWidthCm).toBe(104);
      expect(result.trunkHeightCm).toBe(50);
      expect(result.seatsFoldFlat).toBe(false);
    });

    it('rejects non-finite numbers', () => {
      const result = sanitizeCargoSpecs({
        cargoVolumeL: NaN,
        trunkDepthCm: Infinity,
      });

      expect(result.cargoVolumeL).toBe(420); // fallback
      expect(result.trunkDepthCm).toBe(92); // fallback
    });
  });

  describe('deriveCargoPresetsForCar', () => {
    it('returns carry_on_2 for a compact sedan with adequate volume', () => {
      const presets = deriveCargoPresetsForCar({
        cargoVolumeL: 350,
        trunkDepthCm: 80,
        trunkWidthCm: 100,
        trunkHeightCm: 48,
      });

      expect(presets).toContain('carry_on_2');
      expect(presets).not.toContain('suitcase_large_3');
      expect(presets).not.toContain('stroller');
    });

    it('returns all presets for a large SUV', () => {
      const presets = deriveCargoPresetsForCar({
        cargoVolumeL: 580,
        trunkDepthCm: 108,
        trunkWidthCm: 118,
        trunkHeightCm: 57,
      });

      expect(presets).toEqual(['carry_on_2', 'suitcase_large_3', 'stroller']);
    });

    it('returns empty for a car below all preset thresholds', () => {
      const presets = deriveCargoPresetsForCar({
        cargoVolumeL: 200,
        trunkDepthCm: 50,
        trunkWidthCm: 70,
        trunkHeightCm: 35,
      });

      expect(presets).toEqual([]);
    });

    it('checks all four dimensions, not just volume', () => {
      // High volume but depth too shallow for carry_on_2 (needs 64)
      const presets = deriveCargoPresetsForCar({
        cargoVolumeL: 500,
        trunkDepthCm: 50,
        trunkWidthCm: 120,
        trunkHeightCm: 60,
      });

      expect(presets).toEqual([]);
    });
  });

  describe('evaluateCargoFit', () => {
    const largeCar = {
      cargoVolumeL: 580,
      trunkDepthCm: 108,
      trunkWidthCm: 118,
      trunkHeightCm: 57,
      seatsFoldFlat: true,
    };

    const smallCar = {
      cargoVolumeL: 250,
      trunkDepthCm: 60,
      trunkWidthCm: 80,
      trunkHeightCm: 40,
      seatsFoldFlat: false,
    };

    it('returns match when no cargo filters are active', () => {
      const result = evaluateCargoFit(largeCar, {});

      expect(result.status).toBe('match');
      expect(result.reasons).toEqual([]);
    });

    it('returns match for a car that meets preset requirements', () => {
      const result = evaluateCargoFit(largeCar, { cargoPreset: 'carry_on_2' });

      expect(result.status).toBe('match');
      expect(result.reasons).toEqual([]);
    });

    it('returns no_match when car is well below preset thresholds', () => {
      const result = evaluateCargoFit(smallCar, { cargoPreset: 'suitcase_large_3' });

      expect(result.status).toBe('no_match');
      expect(result.reasons.length).toBeGreaterThan(0);
    });

    it('returns warning when car is marginally below threshold (within 10%)', () => {
      // Volume is 440 vs 470 required = 93.6% = within 90% threshold → warning not hard mismatch
      const marginalCar = {
        cargoVolumeL: 440,
        trunkDepthCm: 110,
        trunkWidthCm: 120,
        trunkHeightCm: 60,
        seatsFoldFlat: true,
      };

      const result = evaluateCargoFit(marginalCar, { cargoPreset: 'suitcase_large_3' });

      expect(result.status).toBe('warning');
      expect(result.reasons).toContain(
        'Cargo volume below 470L for fits 3 large suitcases.',
      );
    });

    it('detects seats-fold-flat requirement failure', () => {
      const result = evaluateCargoFit(
        { ...largeCar, seatsFoldFlat: false },
        { requiresSeatsFoldFlat: true },
      );

      expect(result.status).toBe('no_match');
      expect(result.reasons).toContain('Seats do not fold flat.');
    });

    it('checks minCargoVolumeL filter independently', () => {
      const result = evaluateCargoFit(smallCar, { minCargoVolumeL: 400 });

      expect(result.status).toBe('no_match');
      expect(result.reasons.some((r) => r.includes('400L'))).toBe(true);
    });

    it('includes confidence text in all results', () => {
      const match = evaluateCargoFit(largeCar, { cargoPreset: 'carry_on_2' });
      const fail = evaluateCargoFit(smallCar, { cargoPreset: 'stroller' });

      expect(match.confidenceText).toBe(CARGO_CONFIDENCE_TEXT);
      expect(fail.confidenceText).toBe(CARGO_CONFIDENCE_TEXT);
    });
  });

  describe('inferCargoSpecsFromCar', () => {
    it('returns van specs for minivans', () => {
      const specs = inferCargoSpecsFromCar({ make: 'Honda', model: 'Odyssey', seats: 8 });
      expect(specs.cargoVolumeL).toBe(900);
    });

    it('returns truck specs for pickup trucks', () => {
      const specs = inferCargoSpecsFromCar({ make: 'Ford', model: 'F-150', seats: 5 });
      expect(specs.cargoVolumeL).toBe(760);
    });

    it('returns large SUV specs for known models', () => {
      const specs = inferCargoSpecsFromCar({ make: 'Toyota', model: 'RAV4', seats: 5 });
      expect(specs.cargoVolumeL).toBe(560);
      expect(specs.seatsFoldFlat).toBe(true);
    });

    it('returns large SUV specs for 7+ seaters', () => {
      const specs = inferCargoSpecsFromCar({ make: 'Generic', model: 'Unknown', seats: 7 });
      expect(specs.cargoVolumeL).toBe(560);
    });

    it('returns sedan defaults for unknown small cars', () => {
      const specs = inferCargoSpecsFromCar({ make: 'Honda', model: 'Civic', seats: 5 });
      expect(specs.cargoVolumeL).toBe(430);
      expect(specs.seatsFoldFlat).toBe(false);
    });
  });

  describe('hasActiveCargoFilters', () => {
    it('returns false for empty filters', () => {
      expect(hasActiveCargoFilters({})).toBe(false);
    });

    it('returns true when preset is set', () => {
      expect(hasActiveCargoFilters({ cargoPreset: 'carry_on_2' })).toBe(true);
    });

    it('returns true when minCargoVolumeL is positive', () => {
      expect(hasActiveCargoFilters({ minCargoVolumeL: 300 })).toBe(true);
    });

    it('returns true when requiresSeatsFoldFlat is set', () => {
      expect(hasActiveCargoFilters({ requiresSeatsFoldFlat: true })).toBe(true);
    });

    it('returns false for null/zero values', () => {
      expect(hasActiveCargoFilters({ cargoPreset: null, minCargoVolumeL: 0 })).toBe(false);
    });
  });

  describe('cargoPresetLabel', () => {
    it('returns human-readable label for known presets', () => {
      expect(cargoPresetLabel('carry_on_2')).toBe('Fits 2 carry-ons');
      expect(cargoPresetLabel('suitcase_large_3')).toBe('Fits 3 large suitcases');
      expect(cargoPresetLabel('stroller')).toBe('Fits stroller');
    });

    it('returns fallback for null/undefined', () => {
      expect(cargoPresetLabel(null)).toBe('Cargo preset');
      expect(cargoPresetLabel(undefined)).toBe('Cargo preset');
    });
  });
});
