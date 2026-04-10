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
import {
  getCurrentProfile,
  getOwnerStatus,
  getPreferences,
  getPublicProfile,
  updatePreferences,
  updateProfile,
} from '../services/user.service.js';
import { authenticate } from '../middleware/auth.js';

const mockGetCurrentProfile = vi.mocked(getCurrentProfile);
const mockUpdateProfile = vi.mocked(updateProfile);
const mockGetPreferences = vi.mocked(getPreferences);
const mockUpdatePreferences = vi.mocked(updatePreferences);
const mockGetPublicProfile = vi.mocked(getPublicProfile);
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

describe('Users routes additional coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthUser('user_me_test');
  });

  it('updates the authenticated profile and returns the refreshed profile', async () => {
    mockUpdateProfile.mockResolvedValue(undefined as never);
    mockGetCurrentProfile.mockResolvedValue({
      id: 'user_me_test',
      email: 'updated@example.com',
      name: 'Updated User',
      role: 'renter',
      location: 'Calgary, AB',
    } as never);

    const res = await request(app)
      .patch('/api/me')
      .send({
        name: 'Updated User',
        email: 'updated@example.com',
        location: 'Calgary, AB',
      });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: 'user_me_test',
      email: 'updated@example.com',
      name: 'Updated User',
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith('user_me_test', {
      name: 'Updated User',
      email: 'updated@example.com',
      location: 'Calgary, AB',
    });
    expect(mockGetCurrentProfile).toHaveBeenCalledWith('user_me_test');
  });

  it('returns the authenticated user preferences', async () => {
    mockGetPreferences.mockResolvedValue({
      activeMode: 'rentee',
      notificationsEnabled: true,
      rentee: {
        defaultDriverMode: 'without',
      },
      owner: {
        ownerEnabled: false,
      },
    } as never);

    const res = await request(app).get('/api/me/preferences');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      activeMode: 'rentee',
      notificationsEnabled: true,
      rentee: {
        defaultDriverMode: 'without',
      },
      owner: {
        ownerEnabled: false,
      },
    });
    expect(mockGetPreferences).toHaveBeenCalledWith('user_me_test');
  });

  it('updates preferences for the authenticated user', async () => {
    mockUpdatePreferences.mockResolvedValue({
      activeMode: 'owner',
      notificationsEnabled: false,
      owner: {
        ownerEnabled: true,
        defaultTravelZoneAllowed: 'province',
      },
    } as never);

    const body = {
      activeMode: 'owner',
      notificationsEnabled: false,
      owner: {
        ownerEnabled: true,
        defaultTravelZoneAllowed: 'province',
      },
    };

    const res = await request(app)
      .patch('/api/me/preferences')
      .send(body);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(body);
    expect(mockUpdatePreferences).toHaveBeenCalledWith('user_me_test', body);
  });

  it('returns the authenticated owner status from the legacy owner-status route', async () => {
    mockGetOwnerStatus.mockResolvedValue({
      ownerEnabled: true,
      listingCount: 3,
    } as never);

    const res = await request(app).get('/api/owner/status');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ownerEnabled: true,
      listingCount: 3,
    });
    expect(mockGetOwnerStatus).toHaveBeenCalledWith('user_me_test');
  });

  it('returns a public profile for another user', async () => {
    mockGetPublicProfile.mockResolvedValue({
      id: 'user_public_1',
      name: 'Public User',
      location: 'Edmonton, AB',
      ratingAvg: 4.8,
      ratingCount: 12,
      bio: 'Friendly car owner',
    } as never);

    const res = await request(app).get('/api/users/user_public_1/public');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 'user_public_1',
      name: 'Public User',
      location: 'Edmonton, AB',
      ratingAvg: 4.8,
      ratingCount: 12,
      bio: 'Friendly car owner',
    });
    expect(mockGetPublicProfile).toHaveBeenCalledWith('user_public_1');
  });

  it('blocks unauthenticated preference requests', async () => {
    blockAuth();

    const res = await request(app).get('/api/me/preferences');

    expect(res.status).toBe(401);
    expect(mockGetPreferences).not.toHaveBeenCalled();
  });
});
