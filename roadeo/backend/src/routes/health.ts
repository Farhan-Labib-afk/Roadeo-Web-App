import { Router } from 'express';
import { testConnection } from '../config/database.js';

const router = Router();

/**
 * GET /api/health
 *
 * Unauthenticated health check endpoint for Docker healthchecks,
 * load balancers, and monitoring. Reports the status of each
 * backing service independently.
 */
router.get('/health', async (_req, res) => {
  const dbHealthy = await testConnection();

  const services: Record<string, string> = {
    database: dbHealthy ? 'connected' : 'disconnected',
  };

  const allHealthy = dbHealthy;

  res.status(allHealthy ? 200 : 503).json({
    status: allHealthy ? 'ok' : 'degraded',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    services,
  });
});

export default router;
