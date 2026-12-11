import express from 'express';
import { logger } from '@webhook-hub/shared';
import { healthRouter } from './routes/health.js';
import { ingestRouter } from './routes/ingest.js';
import { metricsRouter } from './routes/metrics.js';
import { adminSourcesRouter } from './routes/admin-sources.js';
import { adminDestinationsRouter } from './routes/admin-destinations.js';
import { adminEventsRouter } from './routes/admin-events.js';
import { adminDeliveriesRouter } from './routes/admin-deliveries.js';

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
app.use('/admin/sources', adminSourcesRouter);
app.use('/admin/destinations', adminDestinationsRouter);
app.use('/admin/events', adminEventsRouter);
app.use('/admin/deliveries', adminDeliveriesRouter);
