/**
 * earningsService.ts
 *
 * Computes owner earnings analytics from existing booking data.
 * No new backend endpoint needed — derives all metrics from
 * GET /api/bookings?role=as_owner which is already implemented.
 */

import { fetchOwnerBookings } from './bookingService';
import type { Booking } from '../types';
import { compareDateOnly, daysBetweenDateOnly, normalizeDateOnly, todayDateOnly } from '../utils/dateOnly';

export type MonthlyEarning = {
  month: string;       // e.g. "Jan 2026"
  year: number;
  monthIndex: number;  // 0-11
  earnings: number;
  bookingCount: number;
  daysRented: number;
};

export type OccupancyData = {
  carId: string;
  carName: string;
  totalDaysAvailable: number;
  totalDaysRented: number;
  occupancyRate: number; // 0-100
};

export type EarningsSummary = {
  totalEarnings: number;
  totalBookings: number;
  totalDaysRented: number;
  averagePerBooking: number;
  bestMonth: MonthlyEarning | null;
  monthlyBreakdown: MonthlyEarning[];
  occupancyByCar: OccupancyData[];
};

/**
 * Calculate rental days between start date and exclusive checkout date.
 */
function daysBetween(startDate: string, endDate: string): number {
  return Math.max(1, daysBetweenDateOnly(startDate, endDate));
}

/**
 * Format a month+year into a readable label.
 */
function formatMonthLabel(year: number, monthIndex: number): string {
  const date = new Date(year, monthIndex, 1);
  return date.toLocaleDateString('en-CA', { month: 'short', year: 'numeric' });
}

/**
 * Build monthly earnings breakdown from completed/approved bookings.
 */
function buildMonthlyBreakdown(bookings: Booking[]): MonthlyEarning[] {
  const map = new Map<string, MonthlyEarning>();

  // Fill all 12 months of the current year with zero earnings
  const now = new Date();
  const currentYear = now.getFullYear();
  for (let m = 0; m < 12; m++) {
    const key = `${currentYear}-${m}`;
    map.set(key, {
      month: formatMonthLabel(currentYear, m),
      year: currentYear,
      monthIndex: m,
      earnings: 0,
      bookingCount: 0,
      daysRented: 0,
    });
  }

  // Fill in actual booking data
  for (const booking of bookings) {
    if (booking.status !== 'approved' && booking.status !== 'completed') continue;

    const [year, month] = normalizeDateOnly(booking.startDate).split('-').map(Number);
    const monthIndex = month - 1;
    const key = `${year}-${monthIndex}`;
    const days = daysBetween(booking.startDate, booking.endDate);

    const existing = map.get(key);
    if (existing) {
      existing.earnings += booking.totalPrice;
      existing.bookingCount += 1;
      existing.daysRented += days;
    } else {
      map.set(key, {
        month: formatMonthLabel(year, monthIndex),
        year,
        monthIndex,
        earnings: booking.totalPrice,
        bookingCount: 1,
        daysRented: days,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.year !== b.year ? a.year - b.year : a.monthIndex - b.monthIndex,
  );
}

/**
 * Build per-car occupancy data.
 * Uses the earliest booking start date as the "available since" reference.
 */
function buildOccupancyData(bookings: Booking[]): OccupancyData[] {
  const carMap = new Map<string, {
    carId: string;
    carName: string;
    earliestDate: string;
    daysRented: number;
  }>();

  for (const booking of bookings) {
    if (booking.status !== 'approved' && booking.status !== 'completed') continue;
    if (!booking.car) continue;

    const carId = booking.carId;
    const carName = `${booking.car.make} ${booking.car.model} ${booking.car.year}`;
    const startDate = normalizeDateOnly(booking.startDate);
    const days = daysBetween(booking.startDate, booking.endDate);

    const existing = carMap.get(carId);
    if (existing) {
      existing.daysRented += days;
      if (compareDateOnly(startDate, existing.earliestDate) < 0) existing.earliestDate = startDate;
    } else {
      carMap.set(carId, { carId, carName, earliestDate: startDate, daysRented: days });
    }
  }

  const today = todayDateOnly();
  return Array.from(carMap.values()).map(({ carId, carName, earliestDate, daysRented }) => {
    const totalDaysAvailable = Math.max(1, daysBetween(earliestDate, today));
    const occupancyRate = Math.min(100, Math.round((daysRented / totalDaysAvailable) * 100));
    return { carId, carName, totalDaysAvailable, totalDaysRented: daysRented, occupancyRate };
  });
}

/**
 * Fetch and compute all earnings analytics for the current owner.
 */
export async function fetchOwnerEarnings(): Promise<EarningsSummary> {
  const bookings = await fetchOwnerBookings({}, {});

  const activeBookings = bookings.filter(
    (b) => b.status === 'approved' || b.status === 'completed',
  );

  const totalEarnings = activeBookings.reduce((sum, b) => sum + b.totalPrice, 0);
  const totalBookings = activeBookings.length;
  const totalDaysRented = activeBookings.reduce(
    (sum, b) => sum + daysBetween(b.startDate, b.endDate), 0,
  );
  const averagePerBooking = totalBookings > 0 ? totalEarnings / totalBookings : 0;

  const monthlyBreakdown = buildMonthlyBreakdown(bookings);
  const bestMonth = monthlyBreakdown.length > 0
    ? monthlyBreakdown.reduce((best, m) => m.earnings > best.earnings ? m : best)
    : null;

  const occupancyByCar = buildOccupancyData(bookings);

  return {
    totalEarnings,
    totalBookings,
    totalDaysRented,
    averagePerBooking,
    bestMonth,
    monthlyBreakdown,
    occupancyByCar,
  };
}
