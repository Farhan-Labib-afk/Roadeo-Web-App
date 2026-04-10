import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';

vi.mock('../services/admin.service.js', () => ({
  getAdminOverview: vi.fn(),
  getAdminUsers: vi.fn(),
  updateAdminUserAccount: vi.fn(),
  updateAdminUserVerification: vi.fn(),
  getAdminListings: vi.fn(),
  updateAdminListingModeration: vi.fn(),
  getAdminBookings: vi.fn(),
}));

vi.mock('../middleware/auth.js', () => ({
  authenticate: vi.fn((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { user?: { userId: string; email: string; role: string } }).user = {
      userId: 'admin_user_1',
      email: 'admin@roadeo.ca',
      role: 'admin',
    };
    next();
  }),
  requireRole: vi.fn((role: string) => (req: Request, res: Response, next: NextFunction) => {
    if (req.user?.role !== role) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } });
      return;
    }
    next();
  }),
}));

vi.mock('../middleware/validate.js', () => ({
  validate: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateParams: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateQuery: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

import adminRouter from '../routes/admin.js';
import {
  getAdminBookings,
  getAdminListings,
  getAdminOverview,
  getAdminUsers,
  updateAdminListingModeration,
  updateAdminUserAccount,
  updateAdminUserVerification,
} from '../services/admin.service.js';
import { authenticate } from '../middleware/auth.js';

const mockGetAdminOverview = vi.mocked(getAdminOverview);
const mockGetAdminUsers = vi.mocked(getAdminUsers);
const mockUpdateAdminUserAccount = vi.mocked(updateAdminUserAccount);
const mockUpdateAdminUserVerification = vi.mocked(updateAdminUserVerification);
const mockGetAdminListings = vi.mocked(getAdminListings);
const mockUpdateAdminListingModeration = vi.mocked(updateAdminListingModeration);
const mockGetAdminBookings = vi.mocked(getAdminBookings);
const mockAuthenticate = vi.mocked(authenticate);

const app = express();
app.use(express.json());
app.use('/api', adminRouter);
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err && typeof err === 'object' && 'statusCode' in err) {
    const { statusCode, code, message } = err as { statusCode: number; code: string; message: string };
    res.status(statusCode).json({ error: { code, message } });
    return;
  }

  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
});

function setAuthUser(userId: string, role: 'renter' | 'rentee' | 'admin' = 'admin') {
  mockAuthenticate.mockImplementation((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { user?: { userId: string; email: string; role: string } }).user = {
      userId,
      email: `${userId}@example.com`,
      role,
    };
    next();
  });
}

function blockAuth() {
  mockAuthenticate.mockImplementation((_req: Request, res: Response) => {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
  });
}

describe('Admin API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthUser('admin_user_1', 'admin');
  });

  it('returns admin overview metrics from GET /api/admin/overview', async () => {
    mockGetAdminOverview.mockResolvedValue({
      metrics: { totalUsers: 12, activeRenters: 4, activeRentees: 6, suspendedUsers: 1, approvedListings: 9, reviewListings: 2, hiddenListings: 1, featuredListings: 3, pendingBookings: 2, approvedBookings: 4, completedBookings: 10 },
      alerts: [],
      recentActivity: [],
    } as never);

    const res = await request(app).get('/api/admin/overview');

    expect(res.status).toBe(200);
    expect(res.body.metrics.totalUsers).toBe(12);
    expect(mockGetAdminOverview).toHaveBeenCalled();
  });

  it('returns filtered admin users from GET /api/admin/users', async () => {
    mockGetAdminUsers.mockResolvedValue({
      users: [{ id: 'user_1', name: 'Owner One', role: 'renter' }],
    } as never);

    const res = await request(app).get('/api/admin/users').query({ search: 'owner', role: 'renter' });

    expect(res.status).toBe(200);
    expect(res.body.users[0]).toMatchObject({ id: 'user_1', name: 'Owner One' });
    expect(mockGetAdminUsers).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'owner', role: 'renter' }),
    );
  });

  it('updates account status from PATCH /api/admin/users/:id/account', async () => {
    mockUpdateAdminUserAccount.mockResolvedValue({
      id: 'user_1',
      accountStatus: 'suspended',
      accountStatusReason: 'Repeated abuse reports',
    } as never);

    const res = await request(app)
      .patch('/api/admin/users/user_1/account')
      .send({ accountStatus: 'suspended', reason: 'Repeated abuse reports' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 'user_1', accountStatus: 'suspended' });
    expect(mockUpdateAdminUserAccount).toHaveBeenCalledWith('admin_user_1', 'user_1', {
      accountStatus: 'suspended',
      reason: 'Repeated abuse reports',
    });
  });

  it('updates verification from PATCH /api/admin/users/:id/verification', async () => {
    mockUpdateAdminUserVerification.mockResolvedValue({
      userId: 'user_1',
      idVerified: true,
    } as never);

    const res = await request(app)
      .patch('/api/admin/users/user_1/verification')
      .send({ idVerified: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ userId: 'user_1', idVerified: true });
    expect(mockUpdateAdminUserVerification).toHaveBeenCalledWith('user_1', { idVerified: true });
  });

  it('returns admin listing queue from GET /api/admin/listings', async () => {
    mockGetAdminListings.mockResolvedValue({
      listings: [{ car: { id: 'car_1' }, moderation: { adminStatus: 'review' } }],
    } as never);

    const res = await request(app).get('/api/admin/listings').query({ status: 'review' });

    expect(res.status).toBe(200);
    expect(res.body.listings[0].car.id).toBe('car_1');
    expect(mockGetAdminListings).toHaveBeenCalledWith(expect.objectContaining({ status: 'review' }));
  });

  it('updates listing moderation from PATCH /api/admin/listings/:id/moderation', async () => {
    mockUpdateAdminListingModeration.mockResolvedValue({
      id: 'car_1',
      adminStatus: 'approved',
      featuredByAdmin: true,
    } as never);

    const res = await request(app)
      .patch('/api/admin/listings/car_1/moderation')
      .send({ adminStatus: 'approved', featuredByAdmin: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 'car_1', adminStatus: 'approved', featuredByAdmin: true });
    expect(mockUpdateAdminListingModeration).toHaveBeenCalledWith('car_1', {
      adminStatus: 'approved',
      featuredByAdmin: true,
    });
  });

  it('returns booking oversight data from GET /api/admin/bookings', async () => {
    mockGetAdminBookings.mockResolvedValue({
      bookings: [{ id: 'booking_1', status: 'pending' }],
    } as never);

    const res = await request(app).get('/api/admin/bookings').query({ status: 'pending' });

    expect(res.status).toBe(200);
    expect(res.body.bookings[0]).toMatchObject({ id: 'booking_1', status: 'pending' });
    expect(mockGetAdminBookings).toHaveBeenCalledWith(expect.objectContaining({ status: 'pending' }));
  });

  it('blocks unauthenticated admin requests', async () => {
    blockAuth();

    const res = await request(app).get('/api/admin/overview');

    expect(res.status).toBe(401);
    expect(mockGetAdminOverview).not.toHaveBeenCalled();
  });

  it('blocks non-admin users from admin routes', async () => {
    setAuthUser('renter_1', 'renter');

    const res = await request(app).get('/api/admin/overview');

    expect(res.status).toBe(403);
    expect(mockGetAdminOverview).not.toHaveBeenCalled();
  });
});
