import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { registerUser, loginUser, getCurrentUser } from '../services/auth.service.js';

const router = Router();

// Validation schemas
const registerSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(1, 'Name is required').max(100, 'Name is too long'),
  role: z.enum(['renter', 'rentee'], { message: 'Role must be either renter or rentee' }),
  phone: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

/**
 * POST /api/auth/register
 *
 * Create a new user account. Returns JWT token and user info.
 * Rate limited to 10 attempts per 15 minutes per IP.
 */
router.post('/auth/register', authLimiter, validate(registerSchema), async (req, res, next) => {
  try {
    const result = await registerUser(req.body);
    res.status(201).json({ data: result });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/login
 *
 * Authenticate with email and password. Returns JWT token and user info.
 * Rate limited to 10 attempts per 15 minutes per IP.
 */
router.post('/auth/login', authLimiter, validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await loginUser(email, password);
    res.status(200).json({ data: result });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/me
 *
 * Get the currently authenticated user's full profile.
 * Requires a valid JWT in the Authorization header.
 */
router.get('/auth/me', authenticate, async (req, res, next) => {
  try {
    const user = await getCurrentUser(req.user!.userId);
    res.status(200).json(user);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/session
 *
 * Lightweight session check — returns the authenticated user if the
 * JWT is valid, or 401 if not. Used by the frontend to verify that
 * the stored token is still good on app load / tab focus.
 */
router.get('/auth/session', authenticate, async (req, res, next) => {
  try {
    const user = await getCurrentUser(req.user!.userId);
    res.status(200).json(user);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/logout
 *
 * Acknowledge a logout request. With stateless JWT there is no
 * server-side session to destroy, but this endpoint lets the
 * frontend call a real API on logout and gives us a hook to add
 * token-blocklist logic later if needed.
 */
router.post('/auth/logout', authenticate, (_req, res) => {
  res.status(200).json({ message: 'Logged out successfully' });
});

export default router;
