import express from 'express';
import { logger } from '@webhook-hub/shared';
import { healthRouter } from './routes/health.js';
import { ingestRouter } from './routes/ingest.js';
import { metricsRouter } from './routes/metrics.js';

export const app = express();

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    logger.info(
      {
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
      },
      'request handled',
    );
  });
  next();
});

app.use(express.json({ limit: '256kb' }));
app.use('/health', healthRouter);
app.use('/ingest', ingestRouter);
app.use('/metrics', metricsRouter);
