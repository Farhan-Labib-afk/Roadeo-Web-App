import type { Request, Response, NextFunction } from 'express';

/**
 * Logs every HTTP request with timestamp, method, path, status code,
 * and response time. On errors, includes the error code from the response body.
 *
 * Format:
 *   [2026-03-23 14:32:01] POST /api/auth/login -> 200 (45ms)
 *   [2026-03-23 14:32:01] POST /api/auth/login -> 401 INVALID_CREDENTIALS (12ms)
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();

  // Capture the original json method to intercept error codes
  const originalJson = res.json.bind(res);
  let errorCode = '';

  res.json = function (body: unknown) {
    if (res.statusCode >= 400 && body && typeof body === 'object' && 'error' in body) {
      const errBody = body as { error?: { code?: string } };
      errorCode = errBody.error?.code || '';
    }
    return originalJson(body);
  };

  res.on('finish', () => {
    const duration = Date.now() - start;
    const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const status = res.statusCode;
    const errSuffix = errorCode ? ` ${errorCode}` : '';
    console.log(`[${timestamp}] ${req.method} ${req.path} -> ${status}${errSuffix} (${duration}ms)`);
  });

  next();
}
