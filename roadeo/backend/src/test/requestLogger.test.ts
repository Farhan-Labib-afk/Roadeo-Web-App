import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

import { requestLogger } from '../middleware/requestLogger.js';

function makeRequest(overrides: Partial<Request> = {}): Request {
  return {
    method: 'GET',
    path: '/api/cars',
    ...overrides,
  } as Request;
}

function makeResponse(statusCode = 200) {
  let finishHandler: (() => void) | undefined;

  const response = {
    statusCode,
    json: vi.fn((body: unknown) => body),
    on: vi.fn((event: string, handler: () => void) => {
      if (event === 'finish') {
        finishHandler = handler;
      }
      return response;
    }),
  } as unknown as Response;

  return {
    response,
    finish: () => finishHandler?.(),
  };
}

describe('requestLogger middleware', () => {
  let next: NextFunction;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-10T19:45:00.000Z'));
    next = vi.fn() as NextFunction;
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('logs successful requests on finish', () => {
    const req = makeRequest();
    const { response: res, finish } = makeResponse(200);

    requestLogger(req, res, next);
    vi.advanceTimersByTime(45);
    finish();

    expect(next).toHaveBeenCalledWith();
    expect(logSpy).toHaveBeenCalledOnce();
    expect(logSpy.mock.calls[0][0]).toContain('GET /api/cars -> 200 (45ms)');
  });

  it('includes the API error code for error responses written through res.json', () => {
    const req = makeRequest({ method: 'POST', path: '/api/auth/login' });
    const { response: res, finish } = makeResponse(401);

    requestLogger(req, res, next);
    vi.advanceTimersByTime(12);
    res.json({
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      },
    });
    finish();

    expect(logSpy).toHaveBeenCalledOnce();
    expect(logSpy.mock.calls[0][0]).toContain('POST /api/auth/login -> 401 INVALID_CREDENTIALS (12ms)');
  });

  it('does not append an error code when the response body has no error payload', () => {
    const req = makeRequest({ path: '/api/profile' });
    const { response: res, finish } = makeResponse(404);

    requestLogger(req, res, next);
    vi.advanceTimersByTime(20);
    res.json({ message: 'Not found' });
    finish();

    expect(logSpy).toHaveBeenCalledOnce();
    expect(logSpy.mock.calls[0][0]).toContain('GET /api/profile -> 404 (20ms)');
    expect(logSpy.mock.calls[0][0]).not.toContain('undefined');
  });
});
