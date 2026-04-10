import type { Request, Response, NextFunction } from 'express';
import { getAuthUserAccess, verifyToken } from '../services/auth.service.js';
import { AppError } from './errorHandler.js';
import type { UserRole } from '../types/index.js';

/**
 * Authentication middleware — verifies the JWT from the Authorization header.
 * Attaches the decoded payload to req.user for downstream route handlers.
 *
 * Expects header format: Authorization: Bearer <token>
 * Throws TOKEN_MISSING (401) if no token is provided.
 * JWT verification errors (expired, invalid) are caught by the global error handler.
 */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new AppError(401, 'TOKEN_MISSING', 'Authentication required. Please log in');
    }

    const [scheme, token, ...rest] = authHeader.trim().split(/\s+/);
    if (scheme !== 'Bearer' || !token || rest.length > 0) {
      throw new AppError(401, 'TOKEN_INVALID', 'Invalid authentication token. Please log in again');
    }

    const payload = verifyToken(token);
    void getAuthUserAccess(payload.userId)
      .then((access) => {
        req.user = access;
        next();
      })
      .catch(next);
  } catch (error) {
    next(error);
  }
}

/**
 * Role-based access control middleware.
 * Must be used AFTER authenticate — it reads req.user.role.
 *
 * Pass one or more allowed roles. If the user's role is not in the list,
 * a FORBIDDEN error is thrown.
 *
 * Usage:
 *   router.post('/cars', authenticate, requireRole('renter'), handler);
 *   router.get('/trips', authenticate, requireRole('rentee'), handler);
 */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AppError(401, 'TOKEN_MISSING', 'Authentication required');
    }

    if (!roles.includes(req.user.role)) {
      throw new AppError(403, 'FORBIDDEN', `This action requires one of these roles: ${roles.join(', ')}`);
    }

    next();
  };
}
