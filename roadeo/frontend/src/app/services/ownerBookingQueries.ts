import type { QueryClient } from '@tanstack/react-query';
import type { Booking } from '../types';

export function ownerBookingsQueryKey(userId?: string) {
  return ['bookings', 'owner', userId || 'guest'] as const;
}

export function upsertOwnerBookingInCache(
  queryClient: QueryClient,
  userId: string | undefined,
  updatedBooking: Booking,
): void {
  queryClient.setQueryData<Booking[]>(ownerBookingsQueryKey(userId), (current = []) => {
    const exists = current.some((booking) => booking.id === updatedBooking.id);
    const next = exists
      ? current.map((booking) => (booking.id === updatedBooking.id ? updatedBooking : booking))
      : [updatedBooking, ...current];

    return [...next].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  });
}
