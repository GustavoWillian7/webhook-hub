import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAdminKey } from '../lib/admin-auth.js';
import { childLogger } from '@webhook-hub/shared';
import crypto from 'crypto';

export const adminSourcesRouter = Router();

adminSourcesRouter.use(requireAdminKey);

const createSourceSchema = z.object({
  slug: z.string().min(1).max(50).regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(100),
});

const updateSourceSchema = z.object({
  name: z.string().min(1).max(100).optional(),
});

adminSourcesRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const sources = await prisma.source.findMany({
      select: { id: true, slug: true, name: true, createdAt: true, updatedAt: true },
    });
    res.json({ data: sources });
  } catch (error) {
    next(error);
  }
});

adminSourcesRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = createSourceSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: 'Invalid input' });
      return;
    }

    const { slug, name } = result.data;

    const secret = generateSecret();
    const source = await prisma.source.create({
      data: { slug, name, signingSecret: secret },
      select: {
        id: true,
        slug: true,
        name: true,
        signingSecret: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    childLogger({ sourceId: source.id }).info('source created');
    res.status(201).json(source);
  } catch (error) {
    next(error);
  }
});

adminSourcesRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const source = await prisma.source.findUnique({
      where: { id },
      select: { id: true, slug: true, name: true, createdAt: true, updatedAt: true },
    });

    if (!source) {
      res.status(404).json({ error: 'Source not found' });
      return;
    }

    res.json(source);
  } catch (error) {
    next(error);
  }
});

adminSourcesRouter.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = updateSourceSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: 'Invalid input' });
      return;
    }

    const source = await prisma.source.update({
      where: { id },
      data: result.data,
      select: { id: true, slug: true, name: true, createdAt: true, updatedAt: true },
    });

    res.json(source);
  } catch (error) {
    next(error);
  }
});

adminSourcesRouter.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await prisma.source.delete({
      where: { id },
    });

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

function generateSecret(): string {
  const bytes = crypto.randomBytes(32);
  return bytes.toString('hex');
}
