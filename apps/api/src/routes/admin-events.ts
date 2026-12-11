import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAdminKey } from '../lib/admin-auth.js';

export const adminEventsRouter = Router();

adminEventsRouter.use(requireAdminKey);

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const listQuerySchema = z.object({
  sourceId: z.string().optional(),
  type: z.string().optional(),
  status: z.enum(['pending', 'succeeded', 'failed', 'dead']).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

adminEventsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = listQuerySchema.safeParse(req.query);
    if (!result.success) {
      res.status(400).json({ error: 'Invalid query parameters' });
      return;
    }

    const { sourceId, type, status, from, to, cursor, limit } = result.data;

    const events = await prisma.event.findMany({
      where: {
        ...(sourceId && { sourceId }),
        ...(type && { type }),
        ...(status && {
          deliveries: {
            some: { status },
          },
        }),
        receivedAt: {
          gte: from,
          lte: to,
        },
        ...(cursor && { id: { gt: cursor } }),
      },
      take: limit + 1,
      orderBy: { receivedAt: 'desc' },
      select: {
        id: true,
        sourceId: true,
        externalId: true,
        type: true,
        receivedAt: true,
      },
    });

    const hasMore = events.length > limit;
    const data = hasMore ? events.slice(0, limit) : events;
    const nextCursor = hasMore ? data[data.length - 1]?.id : undefined;

    res.json({
      data,
      pagination: {
        nextCursor,
        hasMore,
      },
    });
  } catch (error) {
    next(error);
  }
});

adminEventsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        deliveries: {
          include: {
            destination: {
              select: { id: true, name: true, url: true },
            },
            attempts: {
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    if (!event) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    res.json(event);
  } catch (error) {
    next(error);
  }
});
