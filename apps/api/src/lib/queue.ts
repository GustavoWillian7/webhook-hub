import { Queue } from 'bullmq';
import { redis } from './redis.js';

export const deliveryQueue = new Queue('deliveries', {
  connection: redis,
  defaultJobOptions: {
    removeOnComplete: 100,
    removeOnFail: 100,
    attempts: 1, // o controle de retentativas fica no dispatcher
  },
});
