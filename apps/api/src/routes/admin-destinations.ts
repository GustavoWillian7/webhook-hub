import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAdminKey } from '../lib/admin-auth.js';
import { isUnsafeDestination, childLogger } from '@webhook-hub/shared';
import crypto from 'crypto';

export const adminDestinationsRouter = Router();

adminDestinationsRouter.use(requireAdminKey);

const createDestinationSchema = z.object({
  sourceId: z.string().uuid(),
  name: z.string().min(1).max(100),
  url: z.string().url(),
  filterTypes: z.array(z.string().min(1)).default([]),
  active: z.boolean().default(true),
});

const updateDestinationSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  url: z.string().url().optional(),
  filterTypes: z.array(z.string().min(1)).optional(),
  active: z.boolean().optional(),
});

const allowPrivate = process.env.ALLOW_PRIVATE_DESTINATIONS === 'true';

adminDestinationsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sourceId = typeof req.query.sourceId === 'string' ? req.query.sourceId : undefined;

    const destinations = await prisma.destination.findMany({
      where: { sourceId },
      select: {
        id: true,
        sourceId: true,
        name: true,
        url: true,
        filterTypes: true,
        active: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.json({ data: destinations });
  } catch (error) {
    next(error);
  }
});

adminDestinationsRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = createDestinationSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: 'Invalid input' });
      return;
    }

    const { sourceId, name, url, filterTypes, active } = result.data;

    if (isUnsafeDestination(url, allowPrivate)) {
      res.status(400).json({ error: 'URL is not allowed' });
      return;
    }

    const source = await prisma.source.findUnique({ where: { id: sourceId } });
    if (!source) {
      res.status(400).json({ error: 'Source not found' });
      return;
    }

    const signingSecret = generateSecret();
    const destination = await prisma.destination.create({
      data: { sourceId, name, url, signingSecret, filterTypes, active },
      select: {
        id: true,
        sourceId: true,
        name: true,
        url: true,
        filterTypes: true,
        active: true,
        signingSecret: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    childLogger({ destinationId: destination.id }).info('destination created');
    res.status(201).json(destination);
  } catch (error) {
    next(error);
  }
});

adminDestinationsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const destination = await prisma.destination.findUnique({
      where: { id },
      select: {
        id: true,
        sourceId: true,
        name: true,
        url: true,
        filterTypes: true,
        active: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!destination) {
      res.status(404).json({ error: 'Destination not found' });
      return;
    }

    res.json(destination);
  } catch (error) {
    next(error);
  }
});

adminDestinationsRouter.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = updateDestinationSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: 'Invalid input' });
      return;
    }

    if (result.data.url && isUnsafeDestination(result.data.url, allowPrivate)) {
      res.status(400).json({ error: 'URL is not allowed' });
      return;
    }

    const destination = await prisma.destination.update({
      where: { id },
      data: result.data,
      select: {
        id: true,
        sourceId: true,
        name: true,
        url: true,
        filterTypes: true,
        active: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.json(destination);
  } catch (error) {
    next(error);
  }
});

adminDestinationsRouter.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await prisma.destination.delete({
      where: { id },
    });

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

function generateSecret(): string {
  return crypto.randomBytes(32).toString('hex');
}
