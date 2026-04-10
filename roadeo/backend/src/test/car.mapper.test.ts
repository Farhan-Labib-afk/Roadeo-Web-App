import { describe, expect, it } from 'vitest';

import { mapCarRecordToApiCar, type CarRecordShape } from '../services/car.mapper.js';

function makeCarRecord(overrides: Partial<CarRecordShape> = {}): CarRecordShape {
  return {
    id: 'car_1',
    ownerId: 'owner_1',
    ownerNameSnapshot: 'Snapshot Owner',
    make: 'Toyota',
    model: 'Camry',
    year: 2024,
    imageUrl: 'https://example.com/cover.jpg',
    imageUrls: ['https://example.com/cover.jpg', 'https://example.com/side.jpg'],
    pricePerDay: '89.99',
    location: 'Downtown Calgary',
    city: 'Calgary',
    transmission: 'automatic',
    fuelType: 'hybrid',
    seats: 5,
    driverOption: 'both',
    cargoVolumeL: 524,
    trunkDepthCm: 102,
    trunkWidthCm: 118,
    trunkHeightCm: 54,
    seatsFoldFlat: true,
    description: 'Comfortable sedan',
    available: true,
    features: ['Bluetooth', 'Backup Camera'],
    createdAt: new Date('2026-04-10T00:00:00.000Z'),
    updatedAt: new Date('2026-04-11T00:00:00.000Z'),
    ...overrides,
  };
}

describe('car.mapper mapCarRecordToApiCar', () => {
  it('maps a car record into the API response shape', () => {
    const result = mapCarRecordToApiCar(makeCarRecord(), 'Custom Owner');

    expect(result).toEqual({
      id: 'car_1',
      ownerId: 'owner_1',
      ownerName: 'Custom Owner',
      make: 'Toyota',
      model: 'Camry',
      year: 2024,
      imageUrl: 'https://example.com/cover.jpg',
      imageUrls: ['https://example.com/cover.jpg', 'https://example.com/side.jpg'],
      pricePerDay: 89.99,
      location: 'Downtown Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 5,
      driverOption: 'both',
      cargoVolumeL: 524,
      trunkDepthCm: 102,
      trunkWidthCm: 118,
      trunkHeightCm: 54,
      seatsFoldFlat: true,
      description: 'Comfortable sedan',
      available: true,
      adminStatus: 'approved',
      adminStatusReason: '',
      featuredByAdmin: false,
      features: ['Bluetooth', 'Backup Camera'],
      createdAt: '2026-04-10T00:00:00.000Z',
      updatedAt: '2026-04-11T00:00:00.000Z',
    });
  });

  it('falls back to the owner snapshot name when no owner name override is given', () => {
    const result = mapCarRecordToApiCar(makeCarRecord());

    expect(result.ownerName).toBe('Snapshot Owner');
  });

  it('filters non-string image urls and features', () => {
    const result = mapCarRecordToApiCar(makeCarRecord({
      imageUrls: ['https://example.com/cover.jpg', 123, null, 'https://example.com/rear.jpg'],
      features: ['Bluetooth', false, 'USB Charging', { label: 'Sunroof' }],
    }));

    expect(result.imageUrls).toEqual([
      'https://example.com/cover.jpg',
      'https://example.com/rear.jpg',
    ]);
    expect(result.features).toEqual([
      'Bluetooth',
      'USB Charging',
    ]);
  });

  it('returns empty arrays when imageUrls or features are not arrays', () => {
    const result = mapCarRecordToApiCar(makeCarRecord({
      imageUrls: 'https://example.com/not-an-array',
      features: null,
    }));

    expect(result.imageUrls).toEqual([]);
    expect(result.features).toEqual([]);
  });

  it('converts numeric price values and omits undefined optional fields', () => {
    const result = mapCarRecordToApiCar(makeCarRecord({
      pricePerDay: 120,
      driverOption: null,
      updatedAt: undefined,
    }));

    expect(result.pricePerDay).toBe(120);
    expect(result.driverOption).toBeUndefined();
    expect(result).not.toHaveProperty('updatedAt');
  });
});
