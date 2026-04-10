import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

type RuntimeEnv = 'development' | 'production' | 'test';

function resolveGeneralLimit(runtimeEnv: RuntimeEnv) {
  return runtimeEnv === 'production' ? 100 : 1000;
}

export function createGeneralLimiter(runtimeEnv: RuntimeEnv = env.NODE_ENV) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: resolveGeneralLimit(runtimeEnv),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests from this IP address. Please wait 15 minutes before trying again',
      },
    },
  });
}

export function createAuthLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many login attempts. Please wait 15 minutes before trying again',
      },
    },
  });
}

/**
 * General API rate limiter.
 * Production keeps the stricter 100 requests / 15 minutes / IP cap.
 * Local development and demo runs use a higher ceiling so normal flows
 * do not get blocked while exercising the app from one machine.
 */
export const generalLimiter = createGeneralLimiter();

/**
 * Stricter rate limiter for auth endpoints — 10 attempts per 15 minutes.
 * Prevents brute-force login attacks.
 */
export const authLimiter = createAuthLimiter();
