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
    res.status(201).json(result);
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
    res.status(200).json(result);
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
 * Validate a stored token and return the current user's full profile.
 * Called by the frontend on app startup to rehydrate auth state.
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
 * Stateless logout — no server-side session to invalidate.
 * The frontend clears the token locally; this endpoint exists for
 * logging purposes and future token-blacklist support.
 */
router.post('/auth/logout', authenticate, (_req, res) => {
  res.status(200).json({ ok: true });
});

export default router;
