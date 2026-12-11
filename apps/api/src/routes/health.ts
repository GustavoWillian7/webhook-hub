import { Router } from 'express';
import { dbPool } from '../lib/db.js';
import { redis } from '../lib/redis.js';

export const healthRouter = Router();

type HealthStatus = 'ok' | 'error';

interface HealthResponse {
  db: HealthStatus;
  redis: HealthStatus;
}

healthRouter.get('/', async (_req, res) => {
  const result: HealthResponse = { db: 'error', redis: 'error' };

  try {
    await dbPool.query('SELECT 1');
    result.db = 'ok';
  } catch {
    result.db = 'error';
  }

  try {
    await redis.ping();
    result.redis = 'ok';
  } catch {
    result.redis = 'error';
  }

  const isHealthy = result.db === 'ok' && result.redis === 'ok';
  res.status(isHealthy ? 200 : 503).json(result);
});
