import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';

vi.mock('../services/auth.service.js', () => ({
  registerUser: vi.fn(),
  loginUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));

vi.mock('../middleware/validate.js', () => ({
  validate: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock('../middleware/rateLimiter.js', () => ({
  authLimiter: (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock('../middleware/auth.js', () => ({
  authenticate: vi.fn((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { user?: { userId: string; email: string; role: string } }).user = {
      userId: 'user_auth_test',
      email: 'auth@example.com',
      role: 'renter',
    };
    next();
  }),
}));

import authRouter from '../routes/auth.js';
import { getCurrentUser, loginUser, registerUser } from '../services/auth.service.js';
import { authenticate } from '../middleware/auth.js';

const mockRegisterUser = vi.mocked(registerUser);
const mockLoginUser = vi.mocked(loginUser);
const mockGetCurrentUser = vi.mocked(getCurrentUser);
const mockAuthenticate = vi.mocked(authenticate);

const app = express();
app.use(express.json());
app.use('/api', authRouter);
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

describe('Auth API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthUser('user_auth_test');
  });

  describe('POST /api/auth/register', () => {
    it('registers a user and returns the token envelope', async () => {
      mockRegisterUser.mockResolvedValue({
        token: 'jwt-register-token',
        user: {
          id: 'user_registered',
          email: 'registered@example.com',
          name: 'Registered User',
          role: 'rentee',
        },
      } as never);

      const body = {
        email: 'registered@example.com',
        password: 'secret-pass',
        name: 'Registered User',
        role: 'rentee',
        phone: '4035550123',
      };

      const res = await request(app).post('/api/auth/register').send(body);

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        data: {
          token: 'jwt-register-token',
          user: {
            id: 'user_registered',
            email: 'registered@example.com',
            name: 'Registered User',
            role: 'rentee',
          },
        },
      });
      expect(mockRegisterUser).toHaveBeenCalledWith(body);
    });

    it('propagates service errors from register', async () => {
      mockRegisterUser.mockRejectedValue({
        statusCode: 409,
        code: 'CONFLICT',
        message: 'A user with this email already exists',
      });

      const res = await request(app).post('/api/auth/register').send({
        email: 'registered@example.com',
        password: 'secret-pass',
        name: 'Registered User',
        role: 'rentee',
      });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: {
          code: 'CONFLICT',
          message: 'A user with this email already exists',
        },
      });
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in a user and returns the token envelope', async () => {
      mockLoginUser.mockResolvedValue({
        token: 'jwt-login-token',
        user: {
          id: 'user_logged_in',
          email: 'login@example.com',
          name: 'Login User',
          role: 'renter',
        },
      } as never);

      const res = await request(app).post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'secret-pass',
      });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        data: {
          token: 'jwt-login-token',
          user: {
            id: 'user_logged_in',
            email: 'login@example.com',
            name: 'Login User',
            role: 'renter',
          },
        },
      });
      expect(mockLoginUser).toHaveBeenCalledWith('login@example.com', 'secret-pass');
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns the authenticated user profile', async () => {
      mockGetCurrentUser.mockResolvedValue({
        id: 'user_auth_test',
        email: 'auth@example.com',
        name: 'Auth User',
        role: 'renter',
      } as never);

      const res = await request(app).get('/api/auth/me');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: 'user_auth_test',
        email: 'auth@example.com',
        role: 'renter',
      });
      expect(mockGetCurrentUser).toHaveBeenCalledWith('user_auth_test');
    });

    it('blocks unauthenticated auth/me requests', async () => {
      blockAuth();

      const res = await request(app).get('/api/auth/me');

      expect(res.status).toBe(401);
      expect(mockGetCurrentUser).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/auth/session', () => {
    it('returns the authenticated user for session checks', async () => {
      mockGetCurrentUser.mockResolvedValue({
        id: 'user_auth_test',
        email: 'auth@example.com',
        name: 'Session User',
        role: 'renter',
      } as never);

      const res = await request(app).get('/api/auth/session');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: 'user_auth_test',
        email: 'auth@example.com',
        role: 'renter',
      });
      expect(mockGetCurrentUser).toHaveBeenCalledWith('user_auth_test');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('returns the stable logout acknowledgement payload', async () => {
      const res = await request(app).post('/api/auth/logout');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        message: 'Logged out successfully',
      });
    });

    it('blocks unauthenticated logout requests', async () => {
      blockAuth();

      const res = await request(app).post('/api/auth/logout');

      expect(res.status).toBe(401);
    });
  });
});
