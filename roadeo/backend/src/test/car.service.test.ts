import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../config/database.js', () => ({
  db: mockDb,
}));

import {
  createCar,
  deleteCar,
  getArchivedOwnerCars,
  getOwnerCarById,
  restoreCar,
  updateCar,
} from '../services/car.service.js';

type QueryChain = {
  from: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  offset: ReturnType<typeof vi.fn>;
  orderBy: ReturnType<typeof vi.fn>;
  values: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  returning: ReturnType<typeof vi.fn>;
  then: (
    resolve: (value: unknown[]) => unknown,
    reject?: (reason: unknown) => unknown
  ) => Promise<unknown>;
};

let selectResults: unknown[][] = [];
let insertResults: unknown[][] = [];
let updateResults: unknown[][] = [];
let deleteResults: unknown[][] = [];
const createdInsertChains: QueryChain[] = [];
const createdUpdateChains: QueryChain[] = [];
const createdDeleteChains: QueryChain[] = [];

function makeChain(rows: unknown[]): QueryChain {
  const chain = {} as QueryChain;
  chain.from = vi.fn(() => chain);
  chain.where = vi.fn(() => chain);
  chain.limit = vi.fn(() => chain);
  chain.offset = vi.fn(() => chain);
  chain.orderBy = vi.fn(() => chain);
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
  deleteResults = [];
  createdInsertChains.length = 0;
  createdUpdateChains.length = 0;
  createdDeleteChains.length = 0;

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
  mockDb.delete.mockImplementation(() => {
    const chain = makeChain(deleteResults.shift() ?? []);
    createdDeleteChains.push(chain);
    return chain;
  });
});

describe('car.service createCar', () => {
  it('derives ownerNameSnapshot from the authenticated owner record', async () => {
    selectResults = [
      [],
      [{ name: 'Backend Owner' }],
    ];

    insertResults = [
      [
        {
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
        },
      ],
    ];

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
      })
    );
  });

  it('rejects create when fewer than 3 unique images are provided', async () => {
    selectResults = [
      [],
      [{ name: 'Backend Owner' }],
    ];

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
      })
    ).rejects.toThrow('Please provide at least 3 unique car photos');

    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('rejects create when more than 6 unique images are provided', async () => {
    selectResults = [
      [],
      [{ name: 'Backend Owner' }],
    ];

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
      })
    ).rejects.toThrow('Please provide no more than 6 unique car photos');

    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('rejects create when imageUrl does not match the first imageUrls entry', async () => {
    selectResults = [
      [],
      [{ name: 'Backend Owner' }],
    ];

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
      })
    ).rejects.toThrow('imageUrl must match the first entry in imageUrls');

    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('deduplicates and trims imageUrls during create while preserving the first unique image as cover', async () => {
    selectResults = [
      [],
      [{ name: 'Backend Owner' }],
    ];

    insertResults = [
      [
        {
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
        },
      ],
    ];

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
      })
    );
  });
});

describe('car.service getOwnerCarById', () => {
  it('returns the car when the owner matches', async () => {
    selectResults = [
      [],
      [
        {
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
        },
      ],
    ];

    const result = await getOwnerCarById('car_1', 'user_owner_1');

    expect(result).toMatchObject({
      id: 'car_1',
      ownerId: 'user_owner_1',
    });
  });

  it('rejects when the car does not exist', async () => {
    selectResults = [
      [],
      [],
    ];

    await expect(
      getOwnerCarById('nonexistent_car', 'user_owner_1')
    ).rejects.toThrow('Car listing not found');
  });
});

describe('car.service updateCar', () => {
  it('rejects updates on soft-deleted cars', async () => {
    selectResults = [
      [],
      [
        {
          ownerId: 'user_owner_1',
          deletedAt: new Date('2026-03-20'),
        },
      ],
    ];

    await expect(
      updateCar('car_deleted', 'user_owner_1', { make: 'Toyota' })
    ).rejects.toThrow('Car listing not found');
  });

  it('rejects updates from non-owners', async () => {
    selectResults = [
      [],
      [
        {
          ownerId: 'user_owner_1',
          deletedAt: null,
        },
      ],
    ];

    await expect(
      updateCar('car_1', 'user_other', { make: 'Toyota' })
    ).rejects.toThrow('You can only update your own listings');
  });

  it('applies updates for the rightful owner on a live listing', async () => {
    selectResults = [
      [],
      [
        {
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
        },
      ],
    ];

    updateResults = [
      [
        {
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
        },
      ],
    ];

    const result = await updateCar('car_1', 'user_owner_1', { make: 'Toyota' });

    expect(result).toMatchObject({ id: 'car_1', make: 'Toyota' });
    expect(mockDb.update).toHaveBeenCalledOnce();
  });

  it('updates images when a valid 3-image set is provided', async () => {
    selectResults = [
      [],
      [
        {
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
        },
      ],
    ];

    updateResults = [
      [
        {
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
        },
      ],
    ];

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
      })
    );
  });

  it('rejects image updates when fewer than 3 unique images are provided', async () => {
    selectResults = [
      [],
      [
        {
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
        },
      ],
    ];

    await expect(
      updateCar('car_1', 'user_owner_1', {
        imageUrl: 'https://example.com/new-1.jpg',
        imageUrls: [
          'https://example.com/new-1.jpg',
          'https://example.com/new-2.jpg',
        ],
      })
    ).rejects.toThrow('Please provide at least 3 unique car photos');

    expect(mockDb.update).not.toHaveBeenCalled();
  });

  it('rejects image updates when more than 6 unique images are provided', async () => {
    selectResults = [
      [],
      [
        {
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
        },
      ],
    ];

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
      })
    ).rejects.toThrow('Please provide no more than 6 unique car photos');

    expect(mockDb.update).not.toHaveBeenCalled();
  });

  it('rejects image updates when imageUrl does not match the first imageUrls entry', async () => {
    selectResults = [
      [],
      [
        {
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
        },
      ],
    ];

    await expect(
      updateCar('car_1', 'user_owner_1', {
        imageUrl: 'https://example.com/cover.jpg',
        imageUrls: [
          'https://example.com/new-1.jpg',
          'https://example.com/new-2.jpg',
          'https://example.com/new-3.jpg',
        ],
      })
    ).rejects.toThrow('imageUrl must match the first entry in imageUrls');

    expect(mockDb.update).not.toHaveBeenCalled();
  });

  it('rejects image updates when only imageUrl is provided without imageUrls', async () => {
    selectResults = [
      [],
      [
        {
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
        },
      ],
    ];

    await expect(
      updateCar('car_1', 'user_owner_1', {
        imageUrl: 'https://example.com/new-1.jpg',
      })
    ).rejects.toThrow('imageUrl and imageUrls must be updated together');

    expect(mockDb.update).not.toHaveBeenCalled();
  });

  it('rejects image updates when only imageUrls are provided without imageUrl', async () => {
    selectResults = [
      [],
      [
        {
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
        },
      ],
    ];

    await expect(
      updateCar('car_1', 'user_owner_1', {
        imageUrls: [
          'https://example.com/new-1.jpg',
          'https://example.com/new-2.jpg',
          'https://example.com/new-3.jpg',
        ],
      })
    ).rejects.toThrow('imageUrl and imageUrls must be updated together');

    expect(mockDb.update).not.toHaveBeenCalled();
  });
});

describe('car.service archive system', () => {
  it('returns archived owner cars with archive metadata', async () => {
    const deletedAt = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    selectResults = [
      [],
      [
        {
          id: 'car_archived_1',
          ownerId: 'user_owner_1',
          ownerNameSnapshot: 'Backend Owner',
          make: 'Mazda',
          model: 'CX-5',
          year: 2023,
          imageUrl: 'https://example.com/cx5-1.jpg',
          imageUrls: [
            'https://example.com/cx5-1.jpg',
            'https://example.com/cx5-2.jpg',
            'https://example.com/cx5-3.jpg',
          ],
          pricePerDay: '88.00',
          location: 'Beltline Calgary',
          city: 'Calgary',
          transmission: 'automatic',
          fuelType: 'petrol',
          seats: 5,
          driverOption: 'both',
          cargoVolumeL: 560,
          trunkDepthCm: 98,
          trunkWidthCm: 115,
          trunkHeightCm: 58,
          seatsFoldFlat: true,
          description: 'Archived owner car',
          available: false,
          features: ['Bluetooth'],
          createdAt: new Date('2026-04-01T10:00:00Z'),
          updatedAt: new Date('2026-04-02T10:00:00Z'),
          deletedAt,
        },
      ],
      [{ count: 1 }],
    ];

    const result = await getArchivedOwnerCars('user_owner_1');

    expect(result.cars).toHaveLength(1);
    expect(result.cars[0]).toMatchObject({
      id: 'car_archived_1',
      archived: true,
      deletedAt: deletedAt.toISOString(),
      available: false,
    });
    expect(typeof (result.cars[0] as { archiveDaysRemaining: number }).archiveDaysRemaining).toBe('number');
    expect((result.cars[0] as { archiveDaysRemaining: number }).archiveDaysRemaining).toBeGreaterThan(0);
    expect(result.pagination.total).toBe(1);
  });

  it('archives a listing instead of hard deleting it', async () => {
    selectResults = [
      [],
      [
        {
          ownerId: 'user_owner_1',
          deletedAt: null,
        },
      ],
      [],
    ];

    const result = await deleteCar('car_1', 'user_owner_1');

    expect(result).toEqual({
      deleted: true,
      archived: true,
      retentionDays: 90,
    });

    expect(mockDb.update).toHaveBeenCalledOnce();
    expect(createdUpdateChains[0].set).toHaveBeenCalledWith(
      expect.objectContaining({
        available: false,
        deletedAt: expect.any(Date),
        updatedAt: expect.any(Date),
      })
    );
  });

  it('rejects deleting a listing with active bookings', async () => {
    selectResults = [
      [],
      [
        {
          ownerId: 'user_owner_1',
          deletedAt: null,
        },
      ],
      [{ id: 'booking_active_1' }],
    ];

    await expect(
      deleteCar('car_1', 'user_owner_1')
    ).rejects.toThrow(
      'Cannot delete a listing with active bookings. Cancel or complete all pending and approved bookings first.'
    );
  });

  it('rejects deleting an already archived listing', async () => {
    selectResults = [
      [],
      [
        {
          ownerId: 'user_owner_1',
          deletedAt: new Date('2026-04-01T10:00:00Z'),
        },
      ],
    ];

    await expect(
      deleteCar('car_1', 'user_owner_1')
    ).rejects.toThrow('Listing is already archived');
  });

  it('restores an archived listing within the retention window', async () => {
    const deletedAt = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

    selectResults = [
      [],
      [
        {
          id: 'car_1',
          ownerId: 'user_owner_1',
          deletedAt,
        },
      ],
    ];

    updateResults = [
      [
        {
          id: 'car_1',
          ownerId: 'user_owner_1',
          ownerNameSnapshot: 'Backend Owner',
          make: 'Toyota',
          model: 'Camry',
          year: 2024,
          imageUrl: 'https://example.com/camry-1.jpg',
          imageUrls: [
            'https://example.com/camry-1.jpg',
            'https://example.com/camry-2.jpg',
            'https://example.com/camry-3.jpg',
          ],
          pricePerDay: '75.00',
          location: 'Downtown Calgary',
          city: 'Calgary',
          transmission: 'automatic',
          fuelType: 'hybrid',
          seats: 5,
          driverOption: 'both',
          cargoVolumeL: 430,
          trunkDepthCm: 90,
          trunkWidthCm: 104,
          trunkHeightCm: 50,
          seatsFoldFlat: false,
          description: 'Restored car listing',
          available: true,
          features: ['Bluetooth'],
          createdAt: new Date('2026-04-01T10:00:00Z'),
          updatedAt: new Date('2026-04-10T10:00:00Z'),
          deletedAt: null,
        },
      ],
    ];

    const result = await restoreCar('car_1', 'user_owner_1');

    expect(result).toMatchObject({
      id: 'car_1',
      available: true,
    });

    expect(createdUpdateChains[0].set).toHaveBeenCalledWith(
      expect.objectContaining({
        deletedAt: null,
        available: true,
        updatedAt: expect.any(Date),
      })
    );
  });

  it('rejects restoring an archived listing after the retention window expires', async () => {
    const deletedAt = new Date(Date.now() - 95 * 24 * 60 * 60 * 1000);

    selectResults = [
      [],
      [
        {
          id: 'car_1',
          ownerId: 'user_owner_1',
          deletedAt,
        },
      ],
    ];

    await expect(
      restoreCar('car_1', 'user_owner_1')
    ).rejects.toThrow('This archived listing is no longer available for restoration');
  });

  it('rejects restoring a non-archived listing', async () => {
    selectResults = [
      [],
      [
        {
          id: 'car_1',
          ownerId: 'user_owner_1',
          deletedAt: null,
        },
      ],
    ];

    await expect(
      restoreCar('car_1', 'user_owner_1')
    ).rejects.toThrow('Listing is not archived');
  });
});