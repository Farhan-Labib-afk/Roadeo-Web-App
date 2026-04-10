import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../middleware/errorHandler.js';

vi.mock('../services/auth.service.js', () => ({
  verifyToken: vi.fn(),
  getAuthUserAccess: vi.fn(),
}));

import { authenticate, requireRole } from '../middleware/auth.js';
import { getAuthUserAccess, verifyToken } from '../services/auth.service.js';

const mockVerifyToken = vi.mocked(verifyToken);
const mockGetAuthUserAccess = vi.mocked(getAuthUserAccess);

function makeRequest(authorization?: string): Request {
  return {
    headers: authorization ? { authorization } : {},
  } as Request;
}

const res = {} as Response;
const next = vi.fn() as NextFunction;
const nextMock = next as ReturnType<typeof vi.fn>;

describe('auth middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthUserAccess.mockResolvedValue({
      userId: 'user_1',
      email: 'user@example.com',
      role: 'renter',
    });
  });

  it('throws TOKEN_MISSING when the header is absent', () => {
    authenticate(makeRequest(), res, next);
    expect(next).toHaveBeenCalledWith(expect.any(AppError));
    expect((nextMock.mock.calls[0]?.[0] as AppError).code).toBe('TOKEN_MISSING');
  });

  it('throws TOKEN_INVALID when the scheme is malformed', () => {
    authenticate(makeRequest('Token abc123'), res, next);
    expect(next).toHaveBeenCalledWith(expect.any(AppError));
    expect((nextMock.mock.calls[0]?.[0] as AppError).code).toBe('TOKEN_INVALID');
  });

  it('attaches req.user for a valid bearer token', async () => {
    mockVerifyToken.mockReturnValue({
      userId: 'user_1',
      email: 'user@example.com',
      role: 'renter',
    });

    const req = makeRequest('Bearer valid-token');
    authenticate(req, res, next);

    await Promise.resolve();
    expect(mockVerifyToken).toHaveBeenCalledWith('valid-token');
    expect(mockGetAuthUserAccess).toHaveBeenCalledWith('user_1');
    expect(req.user).toEqual({
      userId: 'user_1',
      email: 'user@example.com',
      role: 'renter',
    });
  });

  it('rejects missing req.user in requireRole', () => {
    const guard = requireRole('renter');
    try {
      guard({} as Request, res, next);
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('TOKEN_MISSING');
      return;
    }

    throw new Error('Expected requireRole to throw');
  });

  it('rejects users whose role is not allowed', () => {
    const guard = requireRole('renter');
    const req = { user: { userId: 'user_1', email: 'user@example.com', role: 'rentee' } } as Request;

    try {
      guard(req, res, next);
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('FORBIDDEN');
      return;
    }

    throw new Error('Expected requireRole to throw');
  });
});
