import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAdminKey } from '../lib/admin-auth.js';
import { childLogger } from '@webhook-hub/shared';

export const adminDeliveriesRouter = Router();

adminDeliveriesRouter.use(requireAdminKey);

adminDeliveriesRouter.post('/:id/retry', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

    await prisma.$transaction(async (tx) => {
      const delivery = await tx.delivery.findUnique({ where: { id } });
      if (!delivery) {
        res.status(404).json({ error: 'Delivery not found' });
        return;
      }

      // Upsert na outbox garante um único job para essa delivery.
      await tx.outboxMessage.upsert({
        where: { deliveryId: id },
        update: {},
        create: { deliveryId: id },
      });

      await tx.delivery.update({
        where: { id },
        data: { status: 'pending', nextAttemptAt: new Date() },
      });
    });

    childLogger({ deliveryId: id }).info('delivery scheduled for retry');
    res.json({ id, status: 'scheduled' });
  } catch (error) {
    next(error);
  }
});

const deadFilterSchema = z.object({
  sourceId: z.string().optional(),
  destinationId: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

adminDeliveriesRouter.get('/dead', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = deadFilterSchema.safeParse(req.query);
    if (!result.success) {
      res.status(400).json({ error: 'Invalid query parameters' });
      return;
    }

    const { sourceId, destinationId, from, to } = result.data;

    const deadDeliveries = await prisma.delivery.findMany({
      where: {
        status: 'dead',
        ...(sourceId && { event: { sourceId } }),
        ...(destinationId && { destinationId }),
        updatedAt: {
          gte: from,
          lte: to,
        },
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        eventId: true,
        destinationId: true,
        attemptCount: true,
        updatedAt: true,
        destination: {
          select: { id: true, name: true, url: true },
        },
      },
    });

    res.json({ data: deadDeliveries });
  } catch (error) {
    next(error);
  }
});

const retryDeadSchema = deadFilterSchema;

adminDeliveriesRouter.post(
  '/retry-dead',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = retryDeadSchema.safeParse(req.body);
      if (!result.success) {
        res.status(400).json({ error: 'Invalid input' });
        return;
      }

      const { sourceId, destinationId, from, to } = result.data;

      const deadDeliveries = await prisma.delivery.findMany({
        where: {
          status: 'dead',
          ...(sourceId && { event: { sourceId } }),
          ...(destinationId && { destinationId }),
          updatedAt: {
            gte: from,
            lte: to,
          },
        },
        select: { id: true },
      });

      if (deadDeliveries.length === 0) {
        res.json({ scheduled: 0 });
        return;
      }

      await prisma.$transaction(async (tx) => {
        await tx.outboxMessage.createMany({
          data: deadDeliveries.map((d) => ({ deliveryId: d.id })),
          skipDuplicates: true,
        });

        await tx.delivery.updateMany({
          where: { id: { in: deadDeliveries.map((d) => d.id) } },
          data: { status: 'pending', nextAttemptAt: new Date() },
        });
      });

      childLogger({ count: deadDeliveries.length }).info('dead deliveries scheduled for retry');
      res.json({ scheduled: deadDeliveries.length });
    } catch (error) {
      next(error);
    }
  },
);
