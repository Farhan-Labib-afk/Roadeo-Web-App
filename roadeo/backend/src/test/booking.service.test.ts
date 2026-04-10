import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

import { getUserBookings, createBooking, getBookingById, updateBookingStatus } from '../services/booking.service.js';

type QueryChain = {
  from: ReturnType<typeof vi.fn>;
  innerJoin: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  orderBy: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  offset: ReturnType<typeof vi.fn>;
  values: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  returning: ReturnType<typeof vi.fn>;
  then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>;
};

let selectResults: unknown[][] = [];
let insertResults: unknown[][] = [];
let updateResults: unknown[][] = [];

function makeChain(rows: unknown[]): QueryChain {
  const chain = {} as QueryChain;
  chain.from = vi.fn(() => chain);
  chain.innerJoin = vi.fn(() => chain);
  chain.where = vi.fn(() => chain);
  chain.orderBy = vi.fn(() => chain);
  chain.limit = vi.fn(() => chain);
  chain.offset = vi.fn(() => chain);
  chain.values = vi.fn(() => chain);
  chain.set = vi.fn(() => chain);
  chain.returning = vi.fn(() => Promise.resolve(rows));
  chain.then = (resolve, reject) => Promise.resolve(rows).then(resolve, reject);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-04-10T18:00:00.000Z'));
  selectResults = [];
  insertResults = [];
  updateResults = [];
  mockDb.select.mockImplementation(() => makeChain(selectResults.shift() ?? []));
  mockDb.insert.mockImplementation(() => makeChain(insertResults.shift() ?? []));
  mockDb.update.mockImplementation(() => makeChain(updateResults.shift() ?? []));
});

afterEach(() => {
  vi.useRealTimers();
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
          startDate: '2026-04-10',
          endDate: '2026-04-12',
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
          location: 'Calgary',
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
          description: 'Compact sedan',
          available: true,
          features: ['Bluetooth'],
          createdAt: new Date('2026-03-20T10:00:00Z'),
        },
        ownerName: 'Owner Snapshot',
        renteeName: 'Rentee Name',
      },
    ], [{ count: 1 }]];

    const results = await getUserBookings('user_owner_1', { role: 'as_owner' });

    expect(results.bookings).toHaveLength(1);
    expect(results.bookings[0]).toMatchObject({
      id: 'booking_1',
      startDate: '2026-04-10',
      endDate: '2026-04-12',
      car: { id: 'car_1', make: 'Honda', model: 'Civic', ownerName: 'Owner Snapshot' },
      ownerName: 'Owner Snapshot',
      renteeName: 'Rentee Name',
    });
    expect(results.pagination.total).toBe(1);
  });
});

describe('booking.service createBooking', () => {
  it('creates a pending booking from date-only rental dates', async () => {
    selectResults = [
      [{
        id: 'car_1',
        ownerId: 'user_owner_1',
        available: true,
        deletedAt: null,
        pricePerDay: '75.00',
      }],
      [{ name: 'Rentee Name', email: 'rentee@example.com' }],
      [],
      [{ studentVerified: false }],
    ];
    insertResults = [[{
      id: 'booking_created_1',
      carId: 'car_1',
      renteeId: 'user_rentee_1',
      ownerId: 'user_owner_1',
      startDate: '2026-04-15',
      endDate: '2026-04-18',
      totalPrice: '225.00',
      status: 'pending',
    }]];

    const result = await createBooking({
      carId: 'car_1',
      renteeId: 'user_rentee_1',
      startDate: '2026-04-15',
      endDate: '2026-04-18',
      message: 'Weekend trip',
    });

    expect(result).toMatchObject({
      id: 'booking_created_1',
      startDate: '2026-04-15',
      endDate: '2026-04-18',
      totalPrice: '225.00',
    });
    const insertValues = mockDb.insert.mock.results[0].value.values.mock.calls[0][0];
    expect(insertValues).toMatchObject({
      startDate: '2026-04-15',
      endDate: '2026-04-18',
      totalPrice: '225.00',
      status: 'pending',
    });
  });

  it('rejects timestamp date inputs', async () => {
    selectResults = [[{
      id: 'car_1',
      ownerId: 'user_owner_1',
      available: true,
      deletedAt: null,
      pricePerDay: '75.00',
    }]];

    await expect(
      createBooking({
        carId: 'car_1',
        renteeId: 'user_rentee_1',
        startDate: '2026-04-15T00:00:00.000Z',
        endDate: '2026-04-18',
      }),
    ).rejects.toThrow('Start date must use YYYY-MM-DD format');
  });

  it('rejects past starts, same-day end dates, unavailable cars, self-booking, and approved conflicts', async () => {
    selectResults = [[{
      id: 'car_1',
      ownerId: 'user_owner_1',
      available: true,
      deletedAt: null,
      pricePerDay: '75.00',
    }]];
    await expect(
      createBooking({
        carId: 'car_1',
        renteeId: 'user_rentee_1',
        startDate: '2026-04-09',
        endDate: '2026-04-12',
      }),
    ).rejects.toThrow('Start date cannot be in the past');

    selectResults = [[{
      id: 'car_1',
      ownerId: 'user_owner_1',
      available: true,
      deletedAt: null,
      pricePerDay: '75.00',
    }]];
    await expect(
      createBooking({
        carId: 'car_1',
        renteeId: 'user_rentee_1',
        startDate: '2026-04-12',
        endDate: '2026-04-12',
      }),
    ).rejects.toThrow('End date must be after start date');

    selectResults = [[{
      id: 'car_1',
      ownerId: 'user_owner_1',
      available: false,
      deletedAt: null,
      pricePerDay: '75.00',
    }]];
    await expect(
      createBooking({
        carId: 'car_1',
        renteeId: 'user_rentee_1',
        startDate: '2026-04-15',
        endDate: '2026-04-18',
      }),
    ).rejects.toThrow('This car is not currently available for booking');

    selectResults = [[{
      id: 'car_1',
      ownerId: 'user_owner_1',
      available: true,
      deletedAt: null,
      pricePerDay: '75.00',
    }]];
    await expect(
      createBooking({
        carId: 'car_1',
        renteeId: 'user_owner_1',
        startDate: '2026-04-15',
        endDate: '2026-04-18',
      }),
    ).rejects.toThrow('You cannot book your own car');

    selectResults = [
      [{
        id: 'car_1',
        ownerId: 'user_owner_1',
        available: true,
        deletedAt: null,
        pricePerDay: '75.00',
      }],
      [{ name: 'Rentee Name', email: 'rentee@example.com' }],
      [{ id: 'booking_conflict' }],
    ];
    await expect(
      createBooking({
        carId: 'car_1',
        renteeId: 'user_rentee_1',
        startDate: '2026-04-15',
        endDate: '2026-04-18',
      }),
    ).rejects.toThrow('This car already has an approved booking that overlaps with your requested dates');
  });

  it('rejects booking on a soft-deleted car', async () => {
    // Car exists but is soft-deleted
    selectResults = [[{
      id: 'car_deleted',
      ownerId: 'user_owner_1',
      available: true,
      deletedAt: new Date('2026-03-20'),
      pricePerDay: '65.00',
    }]];

    await expect(
      createBooking({
        carId: 'car_deleted',
        renteeId: 'user_rentee_1',
        startDate: '2026-04-10',
        endDate: '2026-04-12',
      }),
    ).rejects.toThrow('Car listing not found');
  });
});

describe('booking.service getBookingById', () => {
  it('returns ownerName and renteeName in the detail payload', async () => {
    selectResults = [[{
      booking: {
        id: 'booking_detail_1',
        carId: 'car_1',
        ownerId: 'user_owner_1',
        renteeId: 'user_rentee_1',
        status: 'approved',
        startDate: '2026-04-10',
        endDate: '2026-04-12',
      },
      car: {
        id: 'car_1',
        ownerId: 'user_owner_1',
        ownerNameSnapshot: 'Detail Owner',
        make: 'Honda',
        model: 'Civic',
        year: 2024,
        imageUrl: 'https://example.com/civic.jpg',
        imageUrls: ['https://example.com/civic.jpg'],
        pricePerDay: '75.00',
        location: 'Calgary',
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
        description: 'Compact sedan',
        available: true,
        features: ['Bluetooth'],
        createdAt: new Date('2026-03-20T10:00:00Z'),
      },
      ownerName: 'Detail Owner',
      renteeName: 'Detail Rentee',
    }]];

    const result = await getBookingById('booking_detail_1', 'user_owner_1');

    expect(result).toMatchObject({
      id: 'booking_detail_1',
      startDate: '2026-04-10',
      endDate: '2026-04-12',
      car: { id: 'car_1' },
      ownerName: 'Detail Owner',
      renteeName: 'Detail Rentee',
    });
  });

  it('rejects access from non-participants', async () => {
    selectResults = [[{
      booking: {
        id: 'booking_detail_1',
        carId: 'car_1',
        ownerId: 'user_owner_1',
        renteeId: 'user_rentee_1',
        status: 'approved',
      },
      car: {
        id: 'car_1',
        ownerId: 'user_owner_1',
        ownerNameSnapshot: 'Owner',
        make: 'Honda',
        model: 'Civic',
        year: 2024,
        imageUrl: 'https://example.com/civic.jpg',
        imageUrls: ['https://example.com/civic.jpg'],
        pricePerDay: '75.00',
        location: 'Calgary',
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
        description: 'Compact sedan',
        available: true,
        features: ['Bluetooth'],
        createdAt: new Date('2026-03-20T10:00:00Z'),
      },
      ownerName: 'Owner',
      renteeName: 'Rentee',
    }]];

    await expect(
      getBookingById('booking_detail_1', 'user_outsider'),
    ).rejects.toThrow('You do not have access to this booking');
  });
});

describe('booking.service updateBookingStatus', () => {
  it('rejects approving pending bookings whose start date is already past', async () => {
    selectResults = [[{
      id: 'booking_1',
      carId: 'car_1',
      ownerId: 'user_owner_1',
      renteeId: 'user_rentee_1',
      status: 'pending',
      startDate: '2026-04-09',
      endDate: '2026-04-12',
    }]];

    await expect(
      updateBookingStatus('booking_1', 'user_owner_1', 'approved'),
    ).rejects.toThrow('Booking requests cannot be approved after their start date');
  });

  it('rejects approving pending bookings with approved date conflicts', async () => {
    selectResults = [
      [{
        id: 'booking_1',
        carId: 'car_1',
        ownerId: 'user_owner_1',
        renteeId: 'user_rentee_1',
        status: 'pending',
        startDate: '2026-04-15',
        endDate: '2026-04-18',
      }],
      [{ id: 'booking_conflict' }],
    ];

    await expect(
      updateBookingStatus('booking_1', 'user_owner_1', 'approved'),
    ).rejects.toThrow('Another approved booking already exists for these dates');
  });

  it('approves future pending bookings and returns date-only rental dates', async () => {
    selectResults = [
      [{
        id: 'booking_1',
        carId: 'car_1',
        ownerId: 'user_owner_1',
        renteeId: 'user_rentee_1',
        status: 'pending',
        startDate: '2026-04-15',
        endDate: '2026-04-18',
      }],
      [],
    ];
    updateResults = [[{
      id: 'booking_1',
      carId: 'car_1',
      ownerId: 'user_owner_1',
      renteeId: 'user_rentee_1',
      status: 'approved',
      startDate: '2026-04-15',
      endDate: '2026-04-18',
    }]];

    const result = await updateBookingStatus('booking_1', 'user_owner_1', 'approved');

    expect(result).toMatchObject({
      id: 'booking_1',
      status: 'approved',
      startDate: '2026-04-15',
      endDate: '2026-04-18',
    });
  });

  it('rejects completing approved bookings before the checkout date', async () => {
    selectResults = [[{
      id: 'booking_1',
      carId: 'car_1',
      ownerId: 'user_owner_1',
      renteeId: 'user_rentee_1',
      status: 'approved',
      startDate: '2026-04-09',
      endDate: '2026-04-12',
    }]];

    await expect(
      updateBookingStatus('booking_1', 'user_owner_1', 'completed'),
    ).rejects.toThrow('Bookings can only be completed on or after the end date');
  });

  it('rejects cancelling approved bookings on or after the start date', async () => {
    selectResults = [[{
      id: 'booking_1',
      carId: 'car_1',
      ownerId: 'user_owner_1',
      renteeId: 'user_rentee_1',
      status: 'approved',
      startDate: '2026-04-10',
      endDate: '2026-04-12',
    }]];

    await expect(
      updateBookingStatus('booking_1', 'user_rentee_1', 'cancelled'),
    ).rejects.toThrow('Approved bookings can only be cancelled before the start date');
  });
});
