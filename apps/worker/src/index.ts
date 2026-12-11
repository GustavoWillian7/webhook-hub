import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import { Worker } from 'bullmq';
import { redis } from './lib/redis.js';
import { attemptDelivery } from './lib/delivery.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.REDIS_URL) {
  process.loadEnvFile?.(path.resolve(__dirname, '../../../../.env'));
}

const worker = new Worker(
  'deliveries',
  async (job) => {
    const { deliveryId } = job.data as { deliveryId: string };
    await attemptDelivery(deliveryId);
  },
  { connection: redis },
);

async function shutdown(): Promise<void> {
  await worker.close();
  await redis.quit();
  console.log('Worker shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

console.log('Worker started');
