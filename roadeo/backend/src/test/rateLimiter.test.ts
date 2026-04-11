import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';

import { authLimiter, createGeneralLimiter, generalLimiter } from '../middleware/rateLimiter.js';

function makeApp(limiter: typeof generalLimiter) {
  const app = express();
  app.set('trust proxy', true);
  app.use(limiter);
  app.get('/test', (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/fail', (_req, res) => {
    res.status(401).json({ ok: false });
  });
  return app;
}

describe('rateLimiter middleware', () => {
  it('allows requests under the general rate limit', async () => {
    const app = makeApp(generalLimiter);

    const res = await request(app)
      .get('/test')
      .set('X-Forwarded-For', '203.0.113.10');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('blocks failed auth attempts after exceeding the auth rate limit', async () => {
    const app = makeApp(authLimiter);
    const agent = request(app);

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const res = await agent
        .get('/fail')
        .set('X-Forwarded-For', '203.0.113.20');

      expect(res.status).toBe(401);
    }

    const blocked = await agent
      .get('/fail')
      .set('X-Forwarded-For', '203.0.113.20');

    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many login attempts. Please wait 15 minutes before trying again',
      },
    });
  });

  it('does not count successful auth requests toward the failed-login limit', async () => {
    const app = makeApp(authLimiter);
    const agent = request(app);

    for (let attempt = 0; attempt < 12; attempt += 1) {
      const res = await agent
        .get('/test')
        .set('X-Forwarded-For', '203.0.113.25');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    }
  });

  it('returns the general limiter message after more than 100 requests', async () => {
    const app = makeApp(createGeneralLimiter('production'));
    const agent = request(app);

    for (let attempt = 0; attempt < 100; attempt += 1) {
      const res = await agent
        .get('/test')
        .set('X-Forwarded-For', '203.0.113.30');

      expect(res.status).toBe(200);
    }

    const blocked = await agent
      .get('/test')
      .set('X-Forwarded-For', '203.0.113.30');

    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests from this IP address. Please wait 15 minutes before trying again',
      },
    });
  });

  it('uses a much higher general limit outside production to avoid blocking local flows', async () => {
    const app = makeApp(createGeneralLimiter('development'));
    const agent = request(app);

    for (let attempt = 0; attempt < 120; attempt += 1) {
      const res = await agent
        .get('/test')
        .set('X-Forwarded-For', '203.0.113.40');

      expect(res.status).toBe(200);
    }
  });
});
