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
const createdUpdateChains: QueryChain[] = [];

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
  createdUpdateChains.length = 0;

  mockDb.select.mockImplementation(() => makeChain(selectResults.shift() ?? []));
  mockDb.insert.mockImplementation(() => {
    const chain = makeChain(insertResults.shift() ?? []);
    createdInsertChains.push(chain);
    return chain;
  });
  mockDb.update.mockImplementation(() => {
    const chain = makeChain(updateResults.shift() ?? []);
    createdUpdateChains.push(chain);
    return chain;
  });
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
      imageUrl: 'https://example.com/civic-1.jpg',
      imageUrls: [
        'https://example.com/civic-1.jpg',
        'https://example.com/civic-2.jpg',
        'https://example.com/civic-3.jpg',
      ],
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
      imageUrl: 'https://example.com/civic-1.jpg',
      imageUrls: [
        'https://example.com/civic-1.jpg',
        'https://example.com/civic-2.jpg',
        'https://example.com/civic-3.jpg',
      ],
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
        imageUrl: 'https://example.com/civic-1.jpg',
        imageUrls: [
          'https://example.com/civic-1.jpg',
          'https://example.com/civic-2.jpg',
          'https://example.com/civic-3.jpg',
        ],
      }),
    );
  });

  it('rejects create when fewer than 3 unique images are provided', async () => {
    selectResults = [[{ name: 'Backend Owner' }]];

    await expect(
      createCar('user_owner_1', {
        make: 'Honda',
        model: 'Civic',
        year: 2024,
        imageUrl: 'https://example.com/civic-1.jpg',
        imageUrls: [
          'https://example.com/civic-1.jpg',
          'https://example.com/civic-2.jpg',
        ],
        pricePerDay: '75.00',
        location: 'Downtown Calgary',
        city: 'Calgary',
        transmission: 'automatic',
        fuelType: 'hybrid',
        seats: 5,
        description: 'Backend-created car listing',
        features: ['Bluetooth'],
      }),
    ).rejects.toThrow('Please provide at least 3 unique car photos');

    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('rejects create when more than 6 unique images are provided', async () => {
    selectResults = [[{ name: 'Backend Owner' }]];

    await expect(
      createCar('user_owner_1', {
        make: 'Honda',
        model: 'Civic',
        year: 2024,
        imageUrl: 'https://example.com/civic-1.jpg',
        imageUrls: [
          'https://example.com/civic-1.jpg',
          'https://example.com/civic-2.jpg',
          'https://example.com/civic-3.jpg',
          'https://example.com/civic-4.jpg',
          'https://example.com/civic-5.jpg',
          'https://example.com/civic-6.jpg',
          'https://example.com/civic-7.jpg',
        ],
        pricePerDay: '75.00',
        location: 'Downtown Calgary',
        city: 'Calgary',
        transmission: 'automatic',
        fuelType: 'hybrid',
        seats: 5,
        description: 'Backend-created car listing',
        features: ['Bluetooth'],
      }),
    ).rejects.toThrow('Please provide no more than 6 unique car photos');

    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('rejects create when imageUrl does not match the first imageUrls entry', async () => {
    selectResults = [[{ name: 'Backend Owner' }]];

    await expect(
      createCar('user_owner_1', {
        make: 'Honda',
        model: 'Civic',
        year: 2024,
        imageUrl: 'https://example.com/civic-cover.jpg',
        imageUrls: [
          'https://example.com/civic-1.jpg',
          'https://example.com/civic-2.jpg',
          'https://example.com/civic-3.jpg',
        ],
        pricePerDay: '75.00',
        location: 'Downtown Calgary',
        city: 'Calgary',
        transmission: 'automatic',
        fuelType: 'hybrid',
        seats: 5,
        description: 'Backend-created car listing',
        features: ['Bluetooth'],
      }),
    ).rejects.toThrow('imageUrl must match the first entry in imageUrls');

    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('deduplicates and trims imageUrls during create while preserving the first unique image as cover', async () => {
    selectResults = [[{ name: 'Backend Owner' }]];
    insertResults = [[{
      id: 'car_created_2',
      ownerId: 'user_owner_1',
      ownerNameSnapshot: 'Backend Owner',
      make: 'Honda',
      model: 'Civic',
      year: 2024,
      imageUrl: 'https://example.com/civic-1.jpg',
      imageUrls: [
        'https://example.com/civic-1.jpg',
        'https://example.com/civic-2.jpg',
        'https://example.com/civic-3.jpg',
      ],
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

    await createCar('user_owner_1', {
      make: 'Honda',
      model: 'Civic',
      year: 2024,
      imageUrl: ' https://example.com/civic-1.jpg ',
      imageUrls: [
        ' https://example.com/civic-1.jpg ',
        'https://example.com/civic-2.jpg',
        'https://example.com/civic-2.jpg',
        'https://example.com/civic-3.jpg',
      ],
      pricePerDay: '75.00',
      location: 'Downtown Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 5,
      description: 'Backend-created car listing',
      features: ['Bluetooth'],
    });

    expect(createdInsertChains[0].values).toHaveBeenCalledWith(
      expect.objectContaining({
        imageUrl: 'https://example.com/civic-1.jpg',
        imageUrls: [
          'https://example.com/civic-1.jpg',
          'https://example.com/civic-2.jpg',
          'https://example.com/civic-3.jpg',
        ],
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
      imageUrl: 'https://example.com/civic-1.jpg',
      imageUrls: [
        'https://example.com/civic-1.jpg',
        'https://example.com/civic-2.jpg',
        'https://example.com/civic-3.jpg',
      ],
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
      imageUrl: 'https://example.com/civic-1.jpg',
      imageUrls: [
        'https://example.com/civic-1.jpg',
        'https://example.com/civic-2.jpg',
        'https://example.com/civic-3.jpg',
      ],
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

  it('updates images when a valid 3-image set is provided', async () => {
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
      imageUrl: 'https://example.com/old-1.jpg',
      imageUrls: [
        'https://example.com/old-1.jpg',
        'https://example.com/old-2.jpg',
        'https://example.com/old-3.jpg',
      ],
    }]];
    updateResults = [[{
      id: 'car_1',
      ownerId: 'user_owner_1',
      ownerNameSnapshot: 'Backend Owner',
      make: 'Honda',
      model: 'Civic',
      year: 2024,
      imageUrl: 'https://example.com/new-1.jpg',
      imageUrls: [
        'https://example.com/new-1.jpg',
        'https://example.com/new-2.jpg',
        'https://example.com/new-3.jpg',
      ],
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

    const result = await updateCar('car_1', 'user_owner_1', {
      imageUrl: 'https://example.com/new-1.jpg',
      imageUrls: [
        'https://example.com/new-1.jpg',
        'https://example.com/new-2.jpg',
        'https://example.com/new-3.jpg',
      ],
    });

    expect(result).toMatchObject({
      id: 'car_1',
      imageUrl: 'https://example.com/new-1.jpg',
    });
    expect(createdUpdateChains[0].set).toHaveBeenCalledWith(
      expect.objectContaining({
        imageUrl: 'https://example.com/new-1.jpg',
        imageUrls: [
          'https://example.com/new-1.jpg',
          'https://example.com/new-2.jpg',
          'https://example.com/new-3.jpg',
        ],
      }),
    );
  });

  it('rejects image updates when fewer than 3 unique images are provided', async () => {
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
      imageUrl: 'https://example.com/old-1.jpg',
      imageUrls: [
        'https://example.com/old-1.jpg',
        'https://example.com/old-2.jpg',
        'https://example.com/old-3.jpg',
      ],
    }]];

    await expect(
      updateCar('car_1', 'user_owner_1', {
        imageUrl: 'https://example.com/new-1.jpg',
        imageUrls: [
          'https://example.com/new-1.jpg',
          'https://example.com/new-2.jpg',
        ],
      }),
    ).rejects.toThrow('Please provide at least 3 unique car photos');

    expect(mockDb.update).not.toHaveBeenCalled();
  });

  it('rejects image updates when more than 6 unique images are provided', async () => {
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
      imageUrl: 'https://example.com/old-1.jpg',
      imageUrls: [
        'https://example.com/old-1.jpg',
        'https://example.com/old-2.jpg',
        'https://example.com/old-3.jpg',
      ],
    }]];

    await expect(
      updateCar('car_1', 'user_owner_1', {
        imageUrl: 'https://example.com/new-1.jpg',
        imageUrls: [
          'https://example.com/new-1.jpg',
          'https://example.com/new-2.jpg',
          'https://example.com/new-3.jpg',
          'https://example.com/new-4.jpg',
          'https://example.com/new-5.jpg',
          'https://example.com/new-6.jpg',
          'https://example.com/new-7.jpg',
        ],
      }),
    ).rejects.toThrow('Please provide no more than 6 unique car photos');

    expect(mockDb.update).not.toHaveBeenCalled();
  });

  it('rejects image updates when imageUrl does not match the first imageUrls entry', async () => {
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
      imageUrl: 'https://example.com/old-1.jpg',
      imageUrls: [
        'https://example.com/old-1.jpg',
        'https://example.com/old-2.jpg',
        'https://example.com/old-3.jpg',
      ],
    }]];

    await expect(
      updateCar('car_1', 'user_owner_1', {
        imageUrl: 'https://example.com/cover.jpg',
        imageUrls: [
          'https://example.com/new-1.jpg',
          'https://example.com/new-2.jpg',
          'https://example.com/new-3.jpg',
        ],
      }),
    ).rejects.toThrow('imageUrl must match the first entry in imageUrls');

    expect(mockDb.update).not.toHaveBeenCalled();
  });

  it('rejects image updates when only imageUrl is provided without imageUrls', async () => {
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
      imageUrl: 'https://example.com/old-1.jpg',
      imageUrls: [
        'https://example.com/old-1.jpg',
        'https://example.com/old-2.jpg',
        'https://example.com/old-3.jpg',
      ],
    }]];

    await expect(
      updateCar('car_1', 'user_owner_1', {
        imageUrl: 'https://example.com/new-1.jpg',
      }),
    ).rejects.toThrow('imageUrl and imageUrls must be updated together');

    expect(mockDb.update).not.toHaveBeenCalled();
  });

  it('rejects image updates when only imageUrls are provided without imageUrl', async () => {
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
      imageUrl: 'https://example.com/old-1.jpg',
      imageUrls: [
        'https://example.com/old-1.jpg',
        'https://example.com/old-2.jpg',
        'https://example.com/old-3.jpg',
      ],
    }]];

    await expect(
      updateCar('car_1', 'user_owner_1', {
        imageUrls: [
          'https://example.com/new-1.jpg',
          'https://example.com/new-2.jpg',
          'https://example.com/new-3.jpg',
        ],
      }),
    ).rejects.toThrow('imageUrl and imageUrls must be updated together');

    expect(mockDb.update).not.toHaveBeenCalled();
  });
});