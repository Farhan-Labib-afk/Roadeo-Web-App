import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { bookings, cars, userProfiles, users } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';
import type { AccountStatus, AdminListingStatus, BookingStatus, UserRole } from '../types/index.js';
import { mapCarRecordToApiCar } from './car.mapper.js';

type AdminUsersFilters = {
  search?: string;
  role?: UserRole | 'all';
  accountStatus?: AccountStatus | 'all';
  verification?: 'all' | 'trusted' | 'needs_review';
  limit?: number;
};

type AdminListingsFilters = {
  search?: string;
  status?: AdminListingStatus | 'all';
  featured?: 'all' | boolean;
  limit?: number;
};

type AdminBookingsFilters = {
  search?: string;
  status?: BookingStatus | 'all';
  limit?: number;
};

function toNumber(value: string | number | null | undefined): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function clampLimit(value: number | undefined, fallback = 24): number {
  return Math.min(Math.max(value ?? fallback, 1), 100);
}

function buildSearchCondition(search: string | undefined, columns: string[]) {
  const trimmed = search?.trim();
  if (!trimmed) return null;

  const pattern = `%${trimmed.toLowerCase()}%`;
  const fragments = columns.map((column) => sql`LOWER(${sql.raw(column)}) LIKE ${pattern}`);
  const combined = fragments.slice(1).reduce(
    (current, fragment) => sql`${current} OR ${fragment}`,
    fragments[0]!,
  );

  return sql`(${combined})`;
}

export async function getAdminOverview() {
  const [userCounts, listingCounts, bookingCounts, recentUsers, recentListings, recentBookings] = await Promise.all([
    db.select({
      totalUsers: sql<number>`count(*)::int`,
      activeRenters: sql<number>`count(*) FILTER (WHERE ${users.role} = 'renter' AND ${users.accountStatus} = 'active')::int`,
      activeRentees: sql<number>`count(*) FILTER (WHERE ${users.role} = 'rentee' AND ${users.accountStatus} = 'active')::int`,
      suspendedUsers: sql<number>`count(*) FILTER (WHERE ${users.accountStatus} = 'suspended')::int`,
    }).from(users),
    db.select({
      approvedListings: sql<number>`count(*) FILTER (WHERE ${cars.deletedAt} IS NULL AND ${cars.adminStatus} = 'approved')::int`,
      reviewListings: sql<number>`count(*) FILTER (WHERE ${cars.deletedAt} IS NULL AND ${cars.adminStatus} = 'review')::int`,
      hiddenListings: sql<number>`count(*) FILTER (WHERE ${cars.deletedAt} IS NULL AND ${cars.adminStatus} = 'hidden')::int`,
      featuredListings: sql<number>`count(*) FILTER (WHERE ${cars.deletedAt} IS NULL AND ${cars.featuredByAdmin} = true)::int`,
    }).from(cars),
    db.select({
      pendingBookings: sql<number>`count(*) FILTER (WHERE ${bookings.status} = 'pending')::int`,
      approvedBookings: sql<number>`count(*) FILTER (WHERE ${bookings.status} = 'approved')::int`,
      completedBookings: sql<number>`count(*) FILTER (WHERE ${bookings.status} = 'completed')::int`,
    }).from(bookings),
    db.select({
      id: users.id,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
    })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(4),
    db.select({
      id: cars.id,
      make: cars.make,
      model: cars.model,
      year: cars.year,
      adminStatus: cars.adminStatus,
      createdAt: cars.createdAt,
    })
      .from(cars)
      .where(sql`${cars.deletedAt} IS NULL`)
      .orderBy(desc(cars.createdAt))
      .limit(4),
    db.select({
      id: bookings.id,
      status: bookings.status,
      startDate: bookings.startDate,
      createdAt: bookings.createdAt,
      ownerName: users.name,
      renteeName: sql<string>`COALESCE(${bookings.renteeNameSnapshot}, '')`,
      carTitle: sql<string>`CONCAT(${cars.make}, ' ', ${cars.model}, ' ', ${cars.year})`,
    })
      .from(bookings)
      .innerJoin(users, eq(bookings.ownerId, users.id))
      .innerJoin(cars, eq(bookings.carId, cars.id))
      .orderBy(desc(bookings.createdAt))
      .limit(4),
  ]);

  const metrics = {
    totalUsers: userCounts[0]?.totalUsers ?? 0,
    activeRenters: userCounts[0]?.activeRenters ?? 0,
    activeRentees: userCounts[0]?.activeRentees ?? 0,
    suspendedUsers: userCounts[0]?.suspendedUsers ?? 0,
    approvedListings: listingCounts[0]?.approvedListings ?? 0,
    reviewListings: listingCounts[0]?.reviewListings ?? 0,
    hiddenListings: listingCounts[0]?.hiddenListings ?? 0,
    featuredListings: listingCounts[0]?.featuredListings ?? 0,
    pendingBookings: bookingCounts[0]?.pendingBookings ?? 0,
    approvedBookings: bookingCounts[0]?.approvedBookings ?? 0,
    completedBookings: bookingCounts[0]?.completedBookings ?? 0,
  };

  return {
    metrics,
    alerts: [
      {
        id: 'review_listings',
        severity: metrics.reviewListings > 0 ? 'warning' : 'info',
        title: 'Listings waiting for review',
        copy: metrics.reviewListings > 0
          ? 'These cars are hidden from renter search until an admin approves them.'
          : 'No listings are waiting for review right now.',
        count: metrics.reviewListings,
      },
      {
        id: 'suspended_users',
        severity: metrics.suspendedUsers > 0 ? 'critical' : 'info',
        title: 'Suspended accounts',
        copy: metrics.suspendedUsers > 0
          ? 'Suspended users cannot sign in or continue active sessions.'
          : 'No accounts are currently suspended.',
        count: metrics.suspendedUsers,
      },
      {
        id: 'featured_listings',
        severity: metrics.featuredListings > 0 ? 'info' : 'info',
        title: 'Featured listings live',
        copy: 'Featured listings get extra visibility across the renter discovery flow.',
        count: metrics.featuredListings,
      },
    ],
    recentActivity: [
      ...recentUsers.map((entry) => ({
        id: `user_${entry.id}`,
        kind: 'user' as const,
        title: `${entry.name} joined Roadeo`,
        copy: `${entry.role} account created`,
        createdAt: entry.createdAt.toISOString(),
      })),
      ...recentListings.map((entry) => ({
        id: `listing_${entry.id}`,
        kind: 'listing' as const,
        title: `${entry.make} ${entry.model} ${entry.year}`,
        copy: entry.adminStatus === 'review' ? 'Listing is waiting for moderation' : 'Listing was added to the platform',
        createdAt: entry.createdAt.toISOString(),
      })),
      ...recentBookings.map((entry) => ({
        id: `booking_${entry.id}`,
        kind: 'booking' as const,
        title: entry.carTitle,
        copy: `${entry.renteeName || 'Rentee'} -> ${entry.ownerName} (${entry.status})`,
        createdAt: entry.createdAt.toISOString(),
      })),
    ]
      .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
      .slice(0, 8),
  };
}

export async function getAdminUsers(filters: AdminUsersFilters) {
  const conditions = [];
  const searchCondition = buildSearchCondition(filters.search, [
    `"users"."name"`,
    `"users"."email"`,
    `"user_profiles"."location"`,
  ]);

  if (searchCondition) {
    conditions.push(searchCondition);
  }

  if (filters.role && filters.role !== 'all') {
    conditions.push(eq(users.role, filters.role));
  }

  if (filters.accountStatus && filters.accountStatus !== 'all') {
    conditions.push(eq(users.accountStatus, filters.accountStatus));
  }

  if (filters.verification === 'trusted') {
    conditions.push(eq(userProfiles.idVerified, true));
  } else if (filters.verification === 'needs_review') {
    conditions.push(sql`COALESCE(${userProfiles.idVerified}, false) = false`);
  }

  const rows = await db.select({
    id: users.id,
    email: users.email,
    name: users.name,
    role: users.role,
    phone: users.phone,
    createdAt: users.createdAt,
    accountStatus: users.accountStatus,
    accountStatusReason: users.accountStatusReason,
    location: userProfiles.location,
    emailVerified: userProfiles.emailVerified,
    phoneVerified: userProfiles.phoneVerified,
    idVerified: userProfiles.idVerified,
    studentVerified: userProfiles.studentVerified,
    ratingAvg: userProfiles.ratingAvg,
    ratingCount: userProfiles.ratingCount,
    listingCount: sql<number>`(
      SELECT count(*)::int
      FROM cars c
      WHERE c.owner_id = ${users.id}
        AND c.deleted_at IS NULL
    )`,
    liveListingCount: sql<number>`(
      SELECT count(*)::int
      FROM cars c
      WHERE c.owner_id = ${users.id}
        AND c.deleted_at IS NULL
        AND c.available = true
        AND c.admin_status = 'approved'
    )`,
    pendingRequests: sql<number>`(
      SELECT count(*)::int
      FROM bookings b
      WHERE b.owner_id = ${users.id}
        AND b.status = 'pending'
    )`,
    completedTrips: sql<number>`(
      SELECT count(*)::int
      FROM bookings b
      WHERE b.rentee_id = ${users.id}
        AND b.status = 'completed'
    )`,
  })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(
      sql`${users.accountStatus} DESC`,
      desc(users.createdAt),
    )
    .limit(clampLimit(filters.limit));

  return {
    users: rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role as UserRole,
      phone: row.phone ?? undefined,
      createdAt: row.createdAt.toISOString(),
      accountStatus: row.accountStatus as AccountStatus,
      accountStatusReason: row.accountStatusReason,
      location: row.location ?? 'Calgary, AB',
      verification: {
        emailVerified: row.emailVerified ?? false,
        phoneVerified: row.phoneVerified ?? false,
        idVerified: row.idVerified ?? false,
        studentVerified: row.studentVerified ?? false,
      },
      ratingAvg: toNumber(row.ratingAvg),
      ratingCount: row.ratingCount ?? 0,
      stats: {
        listingCount: row.listingCount ?? 0,
        liveListingCount: row.liveListingCount ?? 0,
        pendingRequests: row.pendingRequests ?? 0,
        completedTrips: row.completedTrips ?? 0,
      },
    })),
  };
}

export async function updateAdminUserAccount(actorId: string, userId: string, updates: {
  accountStatus: AccountStatus;
  reason?: string;
}) {
  if (actorId === userId && updates.accountStatus === 'suspended') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Admins cannot suspend their own account');
  }

  const result = await db.update(users)
    .set({
      accountStatus: updates.accountStatus,
      accountStatusReason: updates.accountStatus === 'suspended'
        ? updates.reason?.trim() || 'Suspended by platform support.'
        : '',
    })
    .where(eq(users.id, userId))
    .returning({
      id: users.id,
      accountStatus: users.accountStatus,
      accountStatusReason: users.accountStatusReason,
    });

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'User account not found');
  }

  return result[0];
}

export async function updateAdminUserVerification(userId: string, updates: {
  emailVerified?: boolean;
  phoneVerified?: boolean;
  idVerified?: boolean;
  studentVerified?: boolean;
}) {
  const patch: Record<string, unknown> = {};

  if (updates.emailVerified !== undefined) patch.emailVerified = updates.emailVerified;
  if (updates.phoneVerified !== undefined) patch.phoneVerified = updates.phoneVerified;
  if (updates.idVerified !== undefined) patch.idVerified = updates.idVerified;
  if (updates.studentVerified !== undefined) patch.studentVerified = updates.studentVerified;

  const result = await db.update(userProfiles)
    .set(patch)
    .where(eq(userProfiles.userId, userId))
    .returning({
      userId: userProfiles.userId,
      emailVerified: userProfiles.emailVerified,
      phoneVerified: userProfiles.phoneVerified,
      idVerified: userProfiles.idVerified,
      studentVerified: userProfiles.studentVerified,
    });

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'User profile not found');
  }

  return result[0];
}

export async function getAdminListings(filters: AdminListingsFilters) {
  const conditions = [sql`${cars.deletedAt} IS NULL`];
  const searchCondition = buildSearchCondition(filters.search, [
    `"cars"."make"`,
    `"cars"."model"`,
    `"cars"."city"`,
    `"cars"."location"`,
    `"users"."name"`,
    `"users"."email"`,
  ]);

  if (searchCondition) {
    conditions.push(searchCondition);
  }

  if (filters.status && filters.status !== 'all') {
    conditions.push(eq(cars.adminStatus, filters.status));
  }

  if (filters.featured === true || filters.featured === false) {
    conditions.push(eq(cars.featuredByAdmin, filters.featured));
  }

  const rows = await db.select({
    car: cars,
    ownerId: users.id,
    ownerName: users.name,
    ownerEmail: users.email,
    ownerAccountStatus: users.accountStatus,
    ownerLocation: userProfiles.location,
    ownerRatingAvg: userProfiles.ratingAvg,
    ownerRatingCount: userProfiles.ratingCount,
    ownerCreatedAt: users.createdAt,
    pendingRequests: sql<number>`(
      SELECT count(*)::int
      FROM bookings b
      WHERE b.car_id = ${cars.id}
        AND b.status = 'pending'
    )`,
    upcomingApprovedTrips: sql<number>`(
      SELECT count(*)::int
      FROM bookings b
      WHERE b.car_id = ${cars.id}
        AND b.status = 'approved'
    )`,
  })
    .from(cars)
    .innerJoin(users, eq(users.id, cars.ownerId))
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(and(...conditions))
    .orderBy(
      sql`CASE
        WHEN ${cars.adminStatus} = 'review' THEN 0
        WHEN ${cars.adminStatus} = 'hidden' THEN 1
        ELSE 2
      END`,
      desc(cars.createdAt),
    )
    .limit(clampLimit(filters.limit));

  return {
    listings: rows.map((row) => ({
      car: mapCarRecordToApiCar(row.car, row.ownerName),
      owner: {
        id: row.ownerId,
        name: row.ownerName,
        email: row.ownerEmail,
        accountStatus: row.ownerAccountStatus as AccountStatus,
        location: row.ownerLocation ?? undefined,
        ratingAvg: toNumber(row.ownerRatingAvg),
        ratingCount: row.ownerRatingCount ?? 0,
        memberSince: row.ownerCreatedAt.toISOString(),
      },
      moderation: {
        adminStatus: row.car.adminStatus as AdminListingStatus,
        adminStatusReason: row.car.adminStatusReason,
        featuredByAdmin: row.car.featuredByAdmin,
      },
      stats: {
        pendingRequests: row.pendingRequests ?? 0,
        upcomingApprovedTrips: row.upcomingApprovedTrips ?? 0,
      },
    })),
  };
}

export async function updateAdminListingModeration(carId: string, updates: {
  adminStatus?: AdminListingStatus;
  reason?: string;
  featuredByAdmin?: boolean;
}) {
  const patch: Record<string, unknown> = { updatedAt: new Date() };

  if (updates.adminStatus !== undefined) {
    patch.adminStatus = updates.adminStatus;
    patch.adminStatusReason = updates.adminStatus === 'approved'
      ? ''
      : updates.reason?.trim() || 'Adjusted by platform support.';
  } else if (updates.reason !== undefined) {
    patch.adminStatusReason = updates.reason.trim();
  }

  if (updates.featuredByAdmin !== undefined) {
    patch.featuredByAdmin = updates.featuredByAdmin;
  }

  const result = await db.update(cars)
    .set(patch)
    .where(eq(cars.id, carId))
    .returning({
      id: cars.id,
      adminStatus: cars.adminStatus,
      adminStatusReason: cars.adminStatusReason,
      featuredByAdmin: cars.featuredByAdmin,
    });

  if (result.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Listing not found');
  }

  return result[0];
}

export async function getAdminBookings(filters: AdminBookingsFilters) {
  const conditions = [];
  const searchCondition = buildSearchCondition(filters.search, [
    `"cars"."make"`,
    `"cars"."model"`,
    `"users"."name"`,
    `"bookings"."rentee_name_snapshot"`,
    `"bookings"."rentee_email_snapshot"`,
  ]);

  if (searchCondition) {
    conditions.push(searchCondition);
  }

  if (filters.status && filters.status !== 'all') {
    conditions.push(eq(bookings.status, filters.status));
  }

  const ownerAlias = users;

  const rows = await db.select({
    id: bookings.id,
    status: bookings.status,
    startDate: bookings.startDate,
    endDate: bookings.endDate,
    totalPrice: bookings.totalPrice,
    message: bookings.message,
    createdAt: bookings.createdAt,
    updatedAt: bookings.updatedAt,
    carId: cars.id,
    carMake: cars.make,
    carModel: cars.model,
    carYear: cars.year,
    carLocation: cars.location,
    carAdminStatus: cars.adminStatus,
    carFeatured: cars.featuredByAdmin,
    ownerId: ownerAlias.id,
    ownerName: ownerAlias.name,
    ownerAccountStatus: ownerAlias.accountStatus,
    renteeId: bookings.renteeId,
    renteeName: bookings.renteeNameSnapshot,
    renteeEmail: bookings.renteeEmailSnapshot,
  })
    .from(bookings)
    .innerJoin(cars, eq(cars.id, bookings.carId))
    .innerJoin(ownerAlias, eq(ownerAlias.id, bookings.ownerId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(bookings.createdAt))
    .limit(clampLimit(filters.limit, 30));

  return {
    bookings: rows.map((row) => ({
      id: row.id,
      status: row.status as BookingStatus,
      startDate: row.startDate,
      endDate: row.endDate,
      totalPrice: toNumber(row.totalPrice),
      message: row.message ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      car: {
        id: row.carId,
        title: `${row.carMake} ${row.carModel} ${row.carYear}`,
        location: row.carLocation,
        adminStatus: row.carAdminStatus as AdminListingStatus,
        featuredByAdmin: row.carFeatured,
      },
      owner: {
        id: row.ownerId,
        name: row.ownerName,
        accountStatus: row.ownerAccountStatus as AccountStatus,
      },
      rentee: {
        id: row.renteeId,
        name: row.renteeName ?? 'Unknown rentee',
        email: row.renteeEmail ?? '',
      },
    })),
  };
}
