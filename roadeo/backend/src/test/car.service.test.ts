import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('../config/database.js', () => ({
  db: mockDb,
}));

import { createCar, getOwnerCarById, updateCar } from '../services/car.service.js';

type QueryChain = {
  from: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  values: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  returning: ReturnType<typeof vi.fn>;
  then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>;
};

let selectResults: unknown[][] = [];
let insertResults: unknown[][] = [];
let updateResults: unknown[][] = [];
const createdInsertChains: QueryChain[] = [];

function makeChain(rows: unknown[]): QueryChain {
  const chain = {} as QueryChain;
  chain.from = vi.fn(() => chain);
  chain.where = vi.fn(() => chain);
  chain.limit = vi.fn(() => chain);
  chain.values = vi.fn(() => chain);
  chain.set = vi.fn(() => chain);
  chain.returning = vi.fn(() => Promise.resolve(rows));
  chain.then = (resolve, reject) => Promise.resolve(rows).then(resolve, reject);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  selectResults = [];
  insertResults = [];
  updateResults = [];
  createdInsertChains.length = 0;

  mockDb.select.mockImplementation(() => makeChain(selectResults.shift() ?? []));
  mockDb.insert.mockImplementation(() => {
    const chain = makeChain(insertResults.shift() ?? []);
    createdInsertChains.push(chain);
    return chain;
  });
  mockDb.update.mockImplementation(() => makeChain(updateResults.shift() ?? []));
});

describe('car.service createCar', () => {
  it('derives ownerNameSnapshot from the authenticated owner record', async () => {
    selectResults = [[{ name: 'Backend Owner' }]];
    insertResults = [[{
      id: 'car_created_1',
      ownerId: 'user_owner_1',
      ownerNameSnapshot: 'Backend Owner',
      make: 'Honda',
      model: 'Civic',
      year: 2024,
      imageUrl: 'https://example.com/civic.jpg',
      imageUrls: ['https://example.com/civic.jpg'],
      pricePerDay: '75.00',
      location: 'Downtown Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 5,
      driverOption: null,
      cargoVolumeL: 430,
      trunkDepthCm: 90,
      trunkWidthCm: 104,
      trunkHeightCm: 50,
      seatsFoldFlat: false,
      description: 'Backend-created car listing',
      available: true,
      features: ['Bluetooth'],
      createdAt: new Date('2026-04-01T10:00:00Z'),
    }]];

    const result = await createCar('user_owner_1', {
      make: 'Honda',
      model: 'Civic',
      year: 2024,
      imageUrl: 'https://example.com/civic.jpg',
      imageUrls: ['https://example.com/civic.jpg'],
      pricePerDay: '75.00',
      location: 'Downtown Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 5,
      description: 'Backend-created car listing',
      features: ['Bluetooth'],
    });

    expect(result).toMatchObject({
      id: 'car_created_1',
      ownerId: 'user_owner_1',
      ownerName: 'Backend Owner',
    });
    expect(createdInsertChains[0].values).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: 'user_owner_1',
        ownerNameSnapshot: 'Backend Owner',
      }),
    );
  });
});

describe('car.service getOwnerCarById', () => {
  it('returns the car when the owner matches', async () => {
    selectResults = [[{
      id: 'car_1',
      ownerId: 'user_owner_1',
      ownerNameSnapshot: 'Backend Owner',
      make: 'Honda',
      model: 'Civic',
      year: 2024,
      imageUrl: 'https://example.com/civic.jpg',
      imageUrls: ['https://example.com/civic.jpg'],
      pricePerDay: '75.00',
      location: 'Downtown Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 5,
      driverOption: null,
      cargoVolumeL: 430,
      trunkDepthCm: 90,
      trunkWidthCm: 104,
      trunkHeightCm: 50,
      seatsFoldFlat: false,
      description: 'Backend-created car listing',
      available: true,
      features: ['Bluetooth'],
      createdAt: new Date('2026-04-01T10:00:00Z'),
      deletedAt: null,
    }]];

    const result = await getOwnerCarById('car_1', 'user_owner_1');

    expect(result).toMatchObject({
      id: 'car_1',
      ownerId: 'user_owner_1',
    });
  });

  it('rejects when the car does not exist', async () => {
    selectResults = [[]];

    await expect(
      getOwnerCarById('nonexistent_car', 'user_owner_1'),
    ).rejects.toThrow('Car listing not found');
  });
});

describe('car.service updateCar', () => {
  it('rejects updates on soft-deleted cars', async () => {
    selectResults = [[{
      ownerId: 'user_owner_1',
      deletedAt: new Date('2026-03-20'),
    }]];

    await expect(
      updateCar('car_deleted', 'user_owner_1', { make: 'Toyota' }),
    ).rejects.toThrow('Car listing not found');
  });

  it('rejects updates from non-owners', async () => {
    selectResults = [[{
      ownerId: 'user_owner_1',
      deletedAt: null,
    }]];

    await expect(
      updateCar('car_1', 'user_other', { make: 'Toyota' }),
    ).rejects.toThrow('You can only update your own listings');
  });

  it('applies updates for the rightful owner on a live listing', async () => {
    selectResults = [[{
      ownerId: 'user_owner_1',
      deletedAt: null,
      make: 'Honda',
      model: 'Civic',
      seats: 5,
      cargoVolumeL: 430,
      trunkDepthCm: 90,
      trunkWidthCm: 104,
      trunkHeightCm: 50,
      seatsFoldFlat: false,
    }]];
    updateResults = [[{
      id: 'car_1',
      ownerId: 'user_owner_1',
      ownerNameSnapshot: 'Backend Owner',
      make: 'Toyota',
      model: 'Civic',
      year: 2024,
      imageUrl: 'https://example.com/civic.jpg',
      imageUrls: ['https://example.com/civic.jpg'],
      pricePerDay: '75.00',
      location: 'Downtown Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 5,
      driverOption: null,
      cargoVolumeL: 430,
      trunkDepthCm: 90,
      trunkWidthCm: 104,
      trunkHeightCm: 50,
      seatsFoldFlat: false,
      description: 'Backend-created car listing',
      available: true,
      features: ['Bluetooth'],
      createdAt: new Date('2026-04-01T10:00:00Z'),
    }]];

    const result = await updateCar('car_1', 'user_owner_1', { make: 'Toyota' });

    expect(result).toMatchObject({ id: 'car_1', make: 'Toyota' });
    expect(mockDb.update).toHaveBeenCalledOnce();
  });
});
