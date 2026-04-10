import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';

import { AppError, errorHandler } from '../middleware/errorHandler.js';

function makeRequest(overrides: Partial<Request> = {}): Request {
  return {
    method: 'POST',
    path: '/api/test',
    ...overrides,
  } as Request;
}

function makeResponse() {
  const response = {
    status: vi.fn(),
    json: vi.fn(),
  } as unknown as Response;

  vi.mocked(response.status).mockReturnValue(response);
  return response;
}

const next = vi.fn() as NextFunction;

describe('errorHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('formats AppError responses with status, code, message, and details', () => {
    const req = makeRequest();
    const res = makeResponse();
    const error = new AppError(403, 'FORBIDDEN', 'Access denied', { field: 'role' });

    errorHandler(error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'FORBIDDEN',
        message: 'Access denied',
        details: { field: 'role' },
      },
    });
  });

  it('formats Zod validation errors into a standard validation response', () => {
    const req = makeRequest();
    const res = makeResponse();
    const schema = z.object({
      email: z.string().email(),
      seats: z.number().min(1),
    });
    const parse = schema.safeParse({ email: 'bad-email', seats: 0 });

    if (parse.success) {
      throw new Error('Expected schema validation to fail');
    }

    errorHandler(parse.error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: [
          { field: 'email', message: 'Invalid email' },
          { field: 'seats', message: 'Number must be greater than or equal to 1' },
        ],
      },
    });
  });

  it('maps JWT expiration and invalid token errors to 401 responses', () => {
    const req = makeRequest();

    const expiredRes = makeResponse();
    const expiredError = new Error('jwt expired');
    expiredError.name = 'TokenExpiredError';
    errorHandler(expiredError, req, expiredRes, next);

    expect(expiredRes.status).toHaveBeenCalledWith(401);
    expect(expiredRes.json).toHaveBeenCalledWith({
      error: {
        code: 'TOKEN_EXPIRED',
        message: 'Your session has expired. Please log in again',
      },
    });

    const invalidRes = makeResponse();
    const invalidError = new Error('invalid token');
    invalidError.name = 'JsonWebTokenError';
    errorHandler(invalidError, req, invalidRes, next);

    expect(invalidRes.status).toHaveBeenCalledWith(401);
    expect(invalidRes.json).toHaveBeenCalledWith({
      error: {
        code: 'TOKEN_INVALID',
        message: 'Invalid authentication token. Please log in again',
      },
    });
  });

  it('maps postgres database errors to specific API responses', () => {
    const req = makeRequest();

    const conflictRes = makeResponse();
    errorHandler({ code: '23505' } as unknown as Error, req, conflictRes, next);
    expect(conflictRes.status).toHaveBeenCalledWith(409);
    expect(conflictRes.json).toHaveBeenCalledWith({
      error: {
        code: 'CONFLICT',
        message: 'A record with this value already exists',
      },
    });

    const referenceRes = makeResponse();
    errorHandler({ code: '23503' } as unknown as Error, req, referenceRes, next);
    expect(referenceRes.status).toHaveBeenCalledWith(400);
    expect(referenceRes.json).toHaveBeenCalledWith({
      error: {
        code: 'REFERENCE_ERROR',
        message: 'Referenced record does not exist. Ensure all IDs are valid',
      },
    });

    const constraintRes = makeResponse();
    errorHandler({ code: '23514', constraint: 'cars_price_check' } as unknown as Error, req, constraintRes, next);
    expect(constraintRes.status).toHaveBeenCalledWith(400);
    expect(constraintRes.json).toHaveBeenCalledWith({
      error: {
        code: 'CONSTRAINT_ERROR',
        message: 'Data constraint violation: cars_price_check. Check that all field values are valid',
      },
    });
  });

  it('maps file size and invalid JSON errors to client-friendly responses', () => {
    const req = makeRequest();

    const fileRes = makeResponse();
    errorHandler({ code: 'LIMIT_FILE_SIZE' } as unknown as Error, req, fileRes, next);
    expect(fileRes.status).toHaveBeenCalledWith(413);
    expect(fileRes.json).toHaveBeenCalledWith({
      error: {
        code: 'FILE_TOO_LARGE',
        message: 'File size exceeds the maximum allowed size of 5 MB',
      },
    });

    const jsonRes = makeResponse();
    const syntaxError = new SyntaxError('Unexpected token') as SyntaxError & { body?: string };
    syntaxError.body = '{invalid json';
    errorHandler(syntaxError, req, jsonRes, next);
    expect(jsonRes.status).toHaveBeenCalledWith(400);
    expect(jsonRes.json).toHaveBeenCalledWith({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains invalid JSON. Check your request formatting',
      },
    });
  });

  it('returns a generic 500 for unexpected errors', () => {
    const req = makeRequest();
    const res = makeResponse();

    errorHandler(new Error('boom'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred. Please try again later',
      },
    });
  });
});
