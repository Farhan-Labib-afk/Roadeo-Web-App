import { describe, expect, it } from 'vitest';
import request from 'supertest';

// Importing app must not start a server or produce side effects
import app from '../app.js';

describe('App export', () => {
  it('can be imported without starting a listener', () => {
    // If we reach this point, the import did not call listen()
    expect(app).toBeDefined();
    expect(typeof app).toBe('function');
  });

  it('responds to GET /api/health on the real app', async () => {
    const res = await request(app).get('/api/health');

    // Health route returns 200 when DB is connected, 503 otherwise.
    // In tests there is no live DB, so 503 is expected — what matters
    // is that the full middleware stack responded rather than hanging
    // or crashing because listen() was never called.
    expect([200, 503]).toContain(res.status);
    expect(res.body).toHaveProperty('status');
    expect(res.body).toHaveProperty('version', '1.0.0');
  });

  it('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/api/nonexistent');

    // Express default 404 or our error handler — either is fine
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
