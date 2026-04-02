import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';

vi.mock('../services/user.service.js', () => ({
  getCurrentProfile: vi.fn(),
  updateProfile: vi.fn(),
  getPreferences: vi.fn(),
  updatePreferences: vi.fn(),
  getPublicProfile: vi.fn(),
  getOwnerStatus: vi.fn(),
}));

vi.mock('../middleware/auth.js', () => ({
  authenticate: vi.fn((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { user?: { userId: string; email: string; role: string } }).user = {
      userId: 'user_me_test',
      email: 'me@example.com',
      role: 'renter',
    };
    next();
  }),
}));

vi.mock('../middleware/validate.js', () => ({
  validate: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateParams: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

import usersRouter from '../routes/users.js';
import { getCurrentProfile, getOwnerStatus } from '../services/user.service.js';
import { authenticate } from '../middleware/auth.js';

const mockGetCurrentProfile = vi.mocked(getCurrentProfile);
const mockGetOwnerStatus = vi.mocked(getOwnerStatus);
const mockAuthenticate = vi.mocked(authenticate);

const app = express();
app.use(express.json());
app.use('/api', usersRouter);
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err && typeof err === 'object' && 'statusCode' in err) {
    const { statusCode, code, message } = err as { statusCode: number; code: string; message: string };
    res.status(statusCode).json({ error: { code, message } });
    return;
  }

  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
});

function setAuthUser(userId: string, role: 'renter' | 'rentee' | 'admin' = 'renter') {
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

describe('Users API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthUser('user_me_test');
  });

  it('returns the authenticated user from GET /api/me', async () => {
    mockGetCurrentProfile.mockResolvedValue({
      id: 'user_me_test',
      email: 'me@example.com',
      name: 'Current User',
      role: 'renter',
      location: 'Calgary, AB',
      verification: {
        emailVerified: true,
        phoneVerified: false,
        idVerified: false,
      },
    } as never);

    const res = await request(app).get('/api/me');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: 'user_me_test',
      email: 'me@example.com',
      role: 'renter',
      location: 'Calgary, AB',
    });
    expect(mockGetCurrentProfile).toHaveBeenCalledWith('user_me_test');
  });

  it('returns the canonical owner-status payload from GET /api/me/owner-status', async () => {
    mockGetOwnerStatus.mockResolvedValue({
      ownerEnabled: true,
      listingCount: 2,
    } as never);

    const res = await request(app).get('/api/me/owner-status');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ownerEnabled: true,
      listingCount: 2,
    });
    expect(mockGetOwnerStatus).toHaveBeenCalledWith('user_me_test');
  });

  it('blocks unauthenticated GET /api/me requests', async () => {
    blockAuth();

    const res = await request(app).get('/api/me');

    expect(res.status).toBe(401);
    expect(mockGetCurrentProfile).not.toHaveBeenCalled();
  });
});
