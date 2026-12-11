import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import { Worker } from 'bullmq';
import { redis } from './lib/redis.js';
import { attemptDelivery } from './lib/delivery.js';
import { logger } from '@webhook-hub/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.REDIS_URL) {
  process.loadEnvFile?.(path.resolve(__dirname, '../../../../.env'));
}

const worker = new Worker(
  'deliveries',
  async (job) => {
    const { deliveryId } = job.data as { deliveryId: string };
    const jobLogger = logger.child({ deliveryId, jobId: job.id, attempt: job.attemptsMade + 1 });
    jobLogger.info('processing delivery');
    await attemptDelivery(deliveryId);
    jobLogger.info('delivery processed');
  },
  { connection: redis },
);

function shutdown(signal: string): () => void {
  return () => {
    logger.info({ signal }, 'Received shutdown signal, closing worker');

    // worker.close() espera o job atual terminar e não pega novos.
    worker
      .close()
      .then(async () => {
        logger.info('Worker closed, closing redis');
        await redis.quit();
        logger.info('Worker shutdown complete');
        process.exitCode = 0;
      })
      .catch((error) => {
        logger.error({ error: error.message }, 'Worker shutdown failed');
        process.exitCode = 1;
      });
  };
}

process.on('SIGTERM', shutdown('SIGTERM'));
process.on('SIGINT', shutdown('SIGINT'));

logger.info('Worker started');
