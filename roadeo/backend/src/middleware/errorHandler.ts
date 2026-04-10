import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

/**
 * Custom application error that carries a machine-readable code and HTTP status.
 * Every service and route should throw this instead of plain Error.
 */
export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/**
 * Standard API error response shape. Every error the client receives
 * follows this exact structure so the frontend can parse it reliably.
 */
interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/**
 * Global error handler — MUST be registered as the last middleware.
 * Catches every error and formats it into a consistent JSON response.
 * Stack traces and internal details are logged server-side but never sent to the client.
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response<ApiErrorResponse>,
  _next: NextFunction
): void {
  // Log full error server-side for debugging
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] ${req.method} ${req.path}:`, err);

  // Application errors — thrown intentionally with specific codes
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined && { details: err.details }),
      },
    });
    return;
  }

  // Zod validation errors — request body/params failed schema validation
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  // JWT TokenExpiredError
  if (err.name === 'TokenExpiredError') {
    res.status(401).json({
      error: {
        code: 'TOKEN_EXPIRED',
        message: 'Your session has expired. Please log in again',
      },
    });
    return;
  }

  // JWT JsonWebTokenError (invalid signature, malformed token)
  if (err.name === 'JsonWebTokenError') {
    res.status(401).json({
      error: {
        code: 'TOKEN_INVALID',
        message: 'Invalid authentication token. Please log in again',
      },
    });
    return;
  }

  // Postgres unique constraint violation (duplicate key)
  const pgCode = (err as unknown as Record<string, unknown>).code;
  if (pgCode === '23505') {
    res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'A record with this value already exists',
      },
    });
    return;
  }

  // Postgres exclusion constraint violation (booking date overlap)
  if (pgCode === '23P01') {
    const constraintName = (err as unknown as Record<string, unknown>).constraint;
    res.status(409).json({
      error: {
        code: constraintName === 'ex_bookings_approved_no_overlap' ? 'DATE_CONFLICT' : 'CONFLICT',
        message: constraintName === 'ex_bookings_approved_no_overlap'
          ? 'This car already has an approved booking that overlaps with those dates'
          : 'This record conflicts with an existing record',
      },
    });
    return;
  }

  // Postgres foreign key violation (referenced record doesn't exist)
  if (pgCode === '23503') {
    res.status(400).json({
      error: {
        code: 'REFERENCE_ERROR',
        message: 'Referenced record does not exist. Ensure all IDs are valid',
      },
    });
    return;
  }

  // Postgres check constraint violation
  if (pgCode === '23514') {
    const constraintName = (err as unknown as Record<string, unknown>).constraint;
    res.status(400).json({
      error: {
        code: 'CONSTRAINT_ERROR',
        message: `Data constraint violation: ${constraintName || 'unknown constraint'}. Check that all field values are valid`,
      },
    });
    return;
  }

  // Multer file size error
  if ((err as unknown as Record<string, unknown>).code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({
      error: {
        code: 'FILE_TOO_LARGE',
        message: 'File size exceeds the maximum allowed size of 5 MB',
      },
    });
    return;
  }

  // SyntaxError from malformed JSON body
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains invalid JSON. Check your request formatting',
      },
    });
    return;
  }

  // Everything else — internal server error. Never expose details.
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred. Please try again later',
    },
  });
}
