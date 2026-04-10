import { describe, expect, it } from 'vitest';
import {
  inferCarType,
  deriveInventoryTraits,
  enrichInventoryItem,
  isInventoryCarPubliclyVisible,
} from '../services/inventory.service.js';

describe('inventory.service', () => {
  describe('inferCarType', () => {
    it('classifies expensive cars as luxury', () => {
      expect(inferCarType({ make: 'Toyota', model: 'Camry', pricePerDay: '120.00', seats: 5 })).toBe('luxury');
    });

    it('classifies Tesla as luxury regardless of price', () => {
      expect(inferCarType({ make: 'Tesla', model: 'Model 3', pricePerDay: '80.00', seats: 5 })).toBe('luxury');
    });

    it('classifies BMW as luxury', () => {
      expect(inferCarType({ make: 'BMW', model: 'X3', pricePerDay: '90.00', seats: 5 })).toBe('luxury');
    });

    it('classifies 6+ seaters as SUV', () => {
      expect(inferCarType({ make: 'Kia', model: 'Carnival', pricePerDay: '65.00', seats: 7 })).toBe('suv');
    });

    it('classifies CR-V as SUV', () => {
      expect(inferCarType({ make: 'Honda', model: 'CR-V', pricePerDay: '68.00', seats: 5 })).toBe('suv');
    });

    it('classifies regular sedans', () => {
      expect(inferCarType({ make: 'Honda', model: 'Civic', pricePerDay: '55.00', seats: 5 })).toBe('sedan');
    });
  });

  describe('deriveInventoryTraits', () => {
    const baseCar = {
      id: 'car_test_traits',
      make: 'Honda',
      model: 'Civic',
      pricePerDay: '60.00',
      seats: 5,
      driverOption: 'both' as const,
    };

    it('returns a complete traits object', () => {
      const traits = deriveInventoryTraits(baseCar);

      expect(traits).toHaveProperty('includedKmPerDay');
      expect(traits).toHaveProperty('maxTravelZone');
      expect(traits).toHaveProperty('driverAvailable');
      expect(traits).toHaveProperty('rating');
      expect(traits).toHaveProperty('reviewCount');
      expect(traits).toHaveProperty('carType');
      expect(traits).toHaveProperty('zoneBadge');
      expect(traits).toHaveProperty('badges');
      expect(traits.badges).toHaveLength(3);
    });

    it('produces stable results for the same car ID', () => {
      const first = deriveInventoryTraits(baseCar);
      const second = deriveInventoryTraits(baseCar);

      expect(first).toEqual(second);
    });

    it('uses real owner ratings when provided', () => {
      const traits = deriveInventoryTraits(baseCar, {
        ratingAvg: '4.5',
        ratingCount: 42,
      });

      expect(traits.rating).toBe(4.5);
      expect(traits.reviewCount).toBe(42);
    });

    it('falls back to zero rating when owner data is null', () => {
      const traits = deriveInventoryTraits(baseCar, {
        ratingAvg: null,
        ratingCount: null,
      });

      expect(traits.rating).toBe(0);
      expect(traits.reviewCount).toBe(0);
    });

    it('derives correct driver availability from driverOption', () => {
      const withDriver = deriveInventoryTraits({ ...baseCar, driverOption: 'with' });
      const withoutDriver = deriveInventoryTraits({ ...baseCar, driverOption: 'without' });

      expect(withDriver.driverAvailable).toBe(true);
      expect(withoutDriver.driverAvailable).toBe(false);
    });

    it('includes zone badge in badges array', () => {
      const traits = deriveInventoryTraits(baseCar);

      expect(traits.badges).toContain(traits.zoneBadge);
    });
  });

  describe('enrichInventoryItem', () => {
    const fullCar = {
      id: 'car_enrich_test',
      make: 'Mazda',
      model: 'CX-5',
      year: 2024,
      pricePerDay: '78.00',
      seats: 5,
      driverOption: 'both' as const,
      imageUrl: 'https://example.com/cx5.jpg',
      location: 'Beltline, Calgary',
      city: 'Calgary',
      cargoVolumeL: 550,
      trunkDepthCm: 105,
      trunkWidthCm: 120,
      trunkHeightCm: 58,
      seatsFoldFlat: true,
    };

    it('returns both traits and cargo presets', () => {
      const result = enrichInventoryItem(fullCar);

      expect(result).toHaveProperty('traits');
      expect(result).toHaveProperty('cargoPresets');
      expect(result.traits.carType).toBe('suv');
      expect(result.cargoPresets).toContain('carry_on_2');
    });

    it('passes owner data through to traits', () => {
      const result = enrichInventoryItem(fullCar, {
        ratingAvg: '4.9',
        ratingCount: 100,
      });

      expect(result.traits.rating).toBe(4.9);
      expect(result.traits.reviewCount).toBe(100);
    });

    it('returns empty presets for small cargo dimensions', () => {
      const smallCar = {
        ...fullCar,
        cargoVolumeL: 200,
        trunkDepthCm: 50,
        trunkWidthCm: 60,
        trunkHeightCm: 35,
      };

      const result = enrichInventoryItem(smallCar);
      expect(result.cargoPresets).toEqual([]);
    });
  });

  describe('isInventoryCarPubliclyVisible', () => {
    it('returns true for approved listings owned by active users', () => {
      expect(
        isInventoryCarPubliclyVisible(
          {
            available: true,
            deletedAt: null,
            adminStatus: 'approved',
          } as const,
          'active',
        ),
      ).toBe(true);
    });

    it('returns false for listings under review', () => {
      expect(
        isInventoryCarPubliclyVisible(
          {
            available: true,
            deletedAt: null,
            adminStatus: 'review',
          } as const,
          'active',
        ),
      ).toBe(false);
    });

    it('returns false for hidden, deleted, unavailable, or suspended-owner listings', () => {
      expect(
        isInventoryCarPubliclyVisible(
          {
            available: false,
            deletedAt: null,
            adminStatus: 'approved',
          } as const,
          'active',
        ),
      ).toBe(false);

      expect(
        isInventoryCarPubliclyVisible(
          {
            available: true,
            deletedAt: new Date('2026-04-10T00:00:00.000Z'),
            adminStatus: 'approved',
          } as const,
          'active',
        ),
      ).toBe(false);

      expect(
        isInventoryCarPubliclyVisible(
          {
            available: true,
            deletedAt: null,
            adminStatus: 'hidden',
          } as const,
          'active',
        ),
      ).toBe(false);

      expect(
        isInventoryCarPubliclyVisible(
          {
            available: true,
            deletedAt: null,
            adminStatus: 'approved',
          } as const,
          'suspended',
        ),
      ).toBe(false);
    });
  });
});
