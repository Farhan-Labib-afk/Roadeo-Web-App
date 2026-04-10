import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { z, ZodError } from 'zod';

import { validate, validateParams, validateQuery } from '../middleware/validate.js';

function makeRequest(overrides: Partial<Request> = {}): Request {
  return {
    body: {},
    query: {},
    params: {},
    ...overrides,
  } as Request;
}

const res = {} as Response;

describe('validate middleware', () => {
  let next: NextFunction;

  beforeEach(() => {
    next = vi.fn() as NextFunction;
  });

  it('replaces req.body with parsed body data', () => {
    const middleware = validate(z.object({
      email: z.string().trim().toLowerCase().email(),
      seats: z.coerce.number().int().min(1),
    }));
    const req = makeRequest({
      body: {
        email: '  USER@EXAMPLE.COM  ',
        seats: '5',
      },
    });

    middleware(req, res, next);

    expect(req.body).toEqual({
      email: 'user@example.com',
      seats: 5,
    });
    expect(next).toHaveBeenCalledWith();
  });

  it('passes ZodError to next when body validation fails', () => {
    const middleware = validate(z.object({
      email: z.string().email(),
    }));
    const req = makeRequest({
      body: {
        email: 'not-an-email',
      },
    });

    middleware(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    const [error] = vi.mocked(next).mock.calls[0];
    expect(error).toBeInstanceOf(ZodError);
  });
});

describe('validateQuery middleware', () => {
  let next: NextFunction;

  beforeEach(() => {
    next = vi.fn() as NextFunction;
  });

  it('replaces req.query with parsed query values', () => {
    const middleware = validateQuery(z.object({
      page: z.coerce.number().int().min(1),
      available: z.enum(['true', 'false']).transform((value) => value === 'true'),
    }));
    const req = makeRequest({
      query: {
        page: '2',
        available: 'true',
      },
    });

    middleware(req, res, next);

    expect(req.query).toEqual({
      page: 2,
      available: true,
    });
    expect(next).toHaveBeenCalledWith();
  });

  it('passes ZodError to next when query validation fails', () => {
    const middleware = validateQuery(z.object({
      page: z.coerce.number().int().min(1),
    }));
    const req = makeRequest({
      query: {
        page: '0',
      },
    });

    middleware(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    const [error] = vi.mocked(next).mock.calls[0];
    expect(error).toBeInstanceOf(ZodError);
  });
});

describe('validateParams middleware', () => {
  let next: NextFunction;

  beforeEach(() => {
    next = vi.fn() as NextFunction;
  });

  it('replaces req.params with parsed params', () => {
    const middleware = validateParams(z.object({
      carId: z.string().regex(/^car_[a-z0-9]+$/),
    }));
    const req = makeRequest({
      params: {
        carId: 'car_abc123',
      },
    });

    middleware(req, res, next);

    expect(req.params).toEqual({
      carId: 'car_abc123',
    });
    expect(next).toHaveBeenCalledWith();
  });

  it('passes ZodError to next when params validation fails', () => {
    const middleware = validateParams(z.object({
      carId: z.string().regex(/^car_[a-z0-9]+$/),
    }));
    const req = makeRequest({
      params: {
        carId: 'invalid-id',
      },
    });

    middleware(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    const [error] = vi.mocked(next).mock.calls[0];
    expect(error).toBeInstanceOf(ZodError);
  });
});
