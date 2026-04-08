import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchOwnerEarnings } from './earningsService';

vi.mock('./bookingService', () => ({
  fetchOwnerBookings: vi.fn(),
}));

import { fetchOwnerBookings } from './bookingService';

const mockFetchOwnerBookings = vi.mocked(fetchOwnerBookings);

function makeBooking(overrides: Record<string, unknown> = {}) {
  return {
    id: 'booking_1',
    carId: 'car_1',
    car: undefined,
    renteeId: 'user_2',
    renteeName: 'Alex Chen',
    renteeEmail: 'alex@example.com',
    ownerId: 'user_1',
    startDate: '2026-03-14T00:00:00Z',
    endDate: '2026-03-17T00:00:00Z',
    totalPrice: 147,
    status: 'approved',
    createdAt: '2026-03-10T00:00:00Z',
    updatedAt: '2026-03-10T00:00:00Z',
    ...overrides,
  } as never;
}

describe('fetchOwnerEarnings', () => {
  beforeEach(() => {
    mockFetchOwnerBookings.mockReset();
  });

  it('returns zero summary when there are no bookings', async () => {
    mockFetchOwnerBookings.mockResolvedValueOnce([]);

    const result = await fetchOwnerEarnings();

    expect(result.totalEarnings).toBe(0);
    expect(result.totalBookings).toBe(0);
    expect(result.totalDaysRented).toBe(0);
    expect(result.averagePerBooking).toBe(0);
    expect(result.bestMonth?.earnings).toBe(0);
    expect(result.occupancyByCar).toHaveLength(0);
  });

  it('counts only approved and completed bookings', async () => {
    mockFetchOwnerBookings.mockResolvedValueOnce([
      makeBooking({ status: 'approved', totalPrice: 147 }),
      makeBooking({ id: 'booking_2', status: 'completed', totalPrice: 200 }),
      makeBooking({ id: 'booking_3', status: 'pending', totalPrice: 300 }),
      makeBooking({ id: 'booking_4', status: 'rejected', totalPrice: 400 }),
      makeBooking({ id: 'booking_5', status: 'cancelled', totalPrice: 500 }),
    ]);

    const result = await fetchOwnerEarnings();

    expect(result.totalEarnings).toBe(347);
    expect(result.totalBookings).toBe(2);
  });

  it('calculates correct total days rented', async () => {
    mockFetchOwnerBookings.mockResolvedValueOnce([
      makeBooking({
        status: 'approved',
        startDate: '2026-03-14T00:00:00Z',
        endDate: '2026-03-17T00:00:00Z',
        totalPrice: 147,
      }),
      makeBooking({
        id: 'booking_2',
        status: 'completed',
        startDate: '2026-02-01T00:00:00Z',
        endDate: '2026-02-05T00:00:00Z',
        totalPrice: 200,
      }),
    ]);

    const result = await fetchOwnerEarnings();

    expect(result.totalDaysRented).toBe(7);
  });

  it('calculates correct average per booking', async () => {
    mockFetchOwnerBookings.mockResolvedValueOnce([
      makeBooking({ status: 'approved', totalPrice: 100 }),
      makeBooking({ id: 'booking_2', status: 'approved', totalPrice: 200 }),
    ]);

    const result = await fetchOwnerEarnings();

    expect(result.averagePerBooking).toBe(150);
  });

  it('identifies the best month correctly', async () => {
    mockFetchOwnerBookings.mockResolvedValueOnce([
      makeBooking({
        status: 'approved',
        startDate: '2026-03-14T00:00:00Z',
        endDate: '2026-03-17T00:00:00Z',
        totalPrice: 147,
      }),
      makeBooking({
        id: 'booking_2',
        status: 'completed',
        startDate: '2026-02-01T00:00:00Z',
        endDate: '2026-02-05T00:00:00Z',
        totalPrice: 400,
      }),
    ]);

    const result = await fetchOwnerEarnings();

    expect(result.bestMonth).not.toBeNull();
    expect(result.bestMonth?.earnings).toBe(400);
  });

  it('groups multiple bookings in the same month correctly', async () => {
    mockFetchOwnerBookings.mockResolvedValueOnce([
      makeBooking({
        id: 'booking_1',
        status: 'approved',
        startDate: '2026-03-15T00:00:00Z',
        endDate: '2026-03-18T00:00:00Z',

        totalPrice: 100,
      }),
      makeBooking({
        id: 'booking_2',
        status: 'approved',
        startDate: '2026-03-20T00:00:00Z',
        endDate: '2026-03-23T00:00:00Z',
        totalPrice: 200,
      }),
    ]);

    const result = await fetchOwnerEarnings();

    const marchEntry = result.monthlyBreakdown.find((m) => m.monthIndex === 2);
    expect(marchEntry).toBeDefined();
    expect(marchEntry?.earnings).toBe(300);
    expect(marchEntry?.bookingCount).toBe(2);
  });

  it('includes all 12 months in monthly breakdown', async () => {
    mockFetchOwnerBookings.mockResolvedValueOnce([
      makeBooking({ status: 'approved', totalPrice: 147 }),
    ]);

    const result = await fetchOwnerEarnings();

    expect(result.monthlyBreakdown).toHaveLength(12);
  });

  it('builds occupancy data per car', async () => {
    mockFetchOwnerBookings.mockResolvedValueOnce([
      makeBooking({
        status: 'approved',
        carId: 'car_1',
        car: { make: 'Toyota', model: 'Camry', year: 2022 },
        startDate: '2026-03-14T00:00:00Z',
        endDate: '2026-03-17T00:00:00Z',
        totalPrice: 147,
      }),
    ]);

    const result = await fetchOwnerEarnings();

    expect(result.occupancyByCar).toHaveLength(1);
    expect(result.occupancyByCar[0].carName).toBe('Toyota Camry 2022');
    expect(result.occupancyByCar[0].totalDaysRented).toBe(3);
    expect(result.occupancyByCar[0].occupancyRate).toBeGreaterThan(0);
    expect(result.occupancyByCar[0].occupancyRate).toBeLessThanOrEqual(100);
  });

  it('skips occupancy for bookings without car data', async () => {
    mockFetchOwnerBookings.mockResolvedValueOnce([
      makeBooking({ status: 'approved', car: undefined }),
    ]);

    const result = await fetchOwnerEarnings();

    expect(result.occupancyByCar).toHaveLength(0);
  });
});