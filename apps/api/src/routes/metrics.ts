import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { deliveryQueue } from '../lib/queue.js';

export const metricsRouter = Router();

metricsRouter.get('/', async (_req, res) => {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

  const [statusCounts, queueCount, deliveriesLastHour] = await Promise.all([
    prisma.delivery.groupBy({
      by: ['status'],
      _count: { status: true },
    }),
    deliveryQueue.getWaitingCount(),
    prisma.delivery.count({
      where: {
        createdAt: { gte: oneHourAgo },
      },
    }),
  ]);

  const counts = statusCounts.reduce(
    (acc, item) => {
      acc[item.status] = item._count.status;
      return acc;
    },
    {} as Record<string, number>,
  );

  res.json({
    deliveries: {
      byStatus: counts,
      lastHour: deliveriesLastHour,
      queueWaiting: queueCount,
    },
  });
});
