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

import { getUserBookings } from '../services/booking.service.js';

type QueryChain = {
  from: ReturnType<typeof vi.fn>;
  innerJoin: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  orderBy: ReturnType<typeof vi.fn>;
  then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>;
};

let selectResults: unknown[][] = [];

function makeChain(rows: unknown[]): QueryChain {
  const chain = {} as QueryChain;
  chain.from = vi.fn(() => chain);
  chain.innerJoin = vi.fn(() => chain);
  chain.where = vi.fn(() => chain);
  chain.orderBy = vi.fn(() => chain);
  chain.then = (resolve, reject) => Promise.resolve(rows).then(resolve, reject);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  selectResults = [];
  mockDb.select.mockImplementation(() => makeChain(selectResults.shift() ?? []));
});

describe('booking.service getUserBookings', () => {
  it('returns bookings with nested car payloads for owner views', async () => {
    selectResults = [[
      {
        booking: {
          id: 'booking_1',
          carId: 'car_1',
          renteeId: 'user_rentee_1',
          ownerId: 'user_owner_1',
          status: 'pending',
          startDate: new Date('2026-04-10T09:00:00.000Z'),
          endDate: new Date('2026-04-12T18:00:00.000Z'),
        },
        car: {
          id: 'car_1',
          ownerId: 'user_owner_1',
          ownerNameSnapshot: 'Owner Snapshot',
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
          driverOption: 'both',
          cargoVolumeL: 520,
          trunkDepthCm: 102,
          trunkWidthCm: 118,
          trunkHeightCm: 58,
          seatsFoldFlat: true,
          description: 'Booking test car',
          available: true,
          features: ['Bluetooth'],
          createdAt: new Date('2026-03-01T08:00:00.000Z'),
          updatedAt: new Date('2026-03-01T08:00:00.000Z'),
          deletedAt: null,
        },
        ownerName: 'Owner Snapshot',
        renteeName: 'Rentee Name',
      },
    ]];

    const results = await getUserBookings('user_owner_1', { role: 'as_owner' });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      id: 'booking_1',
      car: {
        id: 'car_1',
        make: 'Honda',
        model: 'Civic',
        imageUrl: 'https://example.com/civic.jpg',
      },
      ownerName: 'Owner Snapshot',
      renteeName: 'Rentee Name',
    });
  });
});
