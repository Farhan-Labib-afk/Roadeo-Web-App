import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../middleware/errorHandler.js';

vi.mock('../services/auth.service.js', () => ({
  verifyToken: vi.fn(),
}));

import { authenticate, requireRole } from '../middleware/auth.js';
import { verifyToken } from '../services/auth.service.js';

const mockVerifyToken = vi.mocked(verifyToken);

function makeRequest(authorization?: string): Request {
  return {
    headers: authorization ? { authorization } : {},
  } as Request;
}

const res = {} as Response;
const next = vi.fn() as NextFunction;

describe('auth middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('throws TOKEN_MISSING when the header is absent', () => {
    try {
      authenticate(makeRequest(), res, next);
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('TOKEN_MISSING');
      return;
    }

    throw new Error('Expected authenticate to throw');
  });

  it('throws TOKEN_INVALID when the scheme is malformed', () => {
    try {
      authenticate(makeRequest('Token abc123'), res, next);
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('TOKEN_INVALID');
      return;
    }

    throw new Error('Expected authenticate to throw');
  });

  it('attaches req.user for a valid bearer token', () => {
    mockVerifyToken.mockReturnValue({
      userId: 'user_1',
      email: 'user@example.com',
      role: 'renter',
    });

    const req = makeRequest('Bearer valid-token');
    authenticate(req, res, next);

    expect(mockVerifyToken).toHaveBeenCalledWith('valid-token');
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
