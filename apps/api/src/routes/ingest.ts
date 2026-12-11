import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { verify, childLogger } from '@webhook-hub/shared';
import { prisma } from '../lib/prisma.js';

export const ingestRouter = Router();

const MAX_BODY_SIZE_BYTES = 256 * 1024; // 256 KB

const ingestParamsSchema = z.object({
  sourceSlug: z.string().min(1),
});

// Preferência: headers (X-Event-Id, X-Event-Type) para não misturar payload.
type IngestBody = {
  externalId?: string;
  type?: string;
};

function tooLarge(req: Request): boolean {
  const length = Number(req.headers['content-length']);
  return Number.isFinite(length) && length > MAX_BODY_SIZE_BYTES;
}

async function findSource(slug: string) {
  return prisma.source.findUnique({
    where: { slug },
    include: {
      destinations: {
        where: { active: true },
      },
    },
  });
}

function matchPattern(type: string, pattern: string): boolean {
  if (!pattern.includes('*')) return type === pattern;
  const regex = new RegExp(`^${pattern.replace(/\*/g, '.*')}$`);
  return regex.test(type);
}

function matchingDestinations(
  destinations: { filterTypes: string[]; id: string }[],
  type: string,
) {
  return destinations.filter((d) => {
    if (d.filterTypes.length === 0) return true;
    return d.filterTypes.some((pattern) => matchPattern(type, pattern));
  });
}

function extractMetadata(
  body: IngestBody,
  headers: Request['headers'],
): { externalId: string; type: string } | null {
  const externalId = body.externalId || headers['x-event-id'];
  const type = body.type || headers['x-event-type'];

  if (!externalId || !type || typeof externalId !== 'string' || typeof type !== 'string') {
    return null;
  }

  return { externalId, type };
}

ingestRouter.post('/:sourceSlug', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (tooLarge(req)) {
      res.status(413).json({ error: 'Payload too large' });
      return;
    }

    const paramsResult = ingestParamsSchema.safeParse(req.params);
    if (!paramsResult.success) {
      res.status(404).json({ error: 'Source not found' });
      return;
    }

    const sourceSlug = paramsResult.data.sourceSlug;
    const source = await findSource(sourceSlug);
    if (!source) {
      childLogger({ sourceSlug }).warn('source not found');
      res.status(404).json({ error: 'Source not found' });
      return;
    }

    const rawBody = req.body;
    const bodyString = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);

    const signatureHeader = req.headers['x-signature'];
    if (typeof signatureHeader !== 'string' || !verify(source.signingSecret, signatureHeader, bodyString)) {
      childLogger({ sourceSlug }).warn('invalid signature');
      res.status(401).json({ error: 'Invalid or missing signature' });
      return;
    }

    const metadata = extractMetadata(rawBody as IngestBody, req.headers);
    if (!metadata) {
      childLogger({ sourceSlug }).warn('missing event metadata');
      res.status(400).json({ error: 'Missing externalId or type' });
      return;
    }

    const { externalId, type } = metadata;
    const ingestLogger = childLogger({ sourceSlug, externalId, eventType: type });

    ingestLogger.info('ingesting event');

    const existingEvent = await prisma.event.findUnique({
      where: { sourceId_externalId: { sourceId: source.id, externalId } },
    });

    if (existingEvent) {
      ingestLogger.info('event already received');
      res.status(200).json({ id: existingEvent.id, status: 'already_received' });
      return;
    }

    const matched = matchingDestinations(source.destinations, type);

    const created = await prisma.$transaction(async (tx) => {
      const event = await tx.event.create({
        data: {
          sourceId: source.id,
          externalId,
          type,
          payload: rawBody,
          headers: req.headers as Record<string, string | string[]>,
        },
      });

      if (matched.length > 0) {
        const deliveries = await tx.delivery.createManyAndReturn({
          data: matched.map((destination) => ({
            eventId: event.id,
            destinationId: destination.id,
            status: 'pending' as const,
            attemptCount: 0,
          })),
        });

        await tx.outboxMessage.createMany({
          data: deliveries.map((delivery) => ({
            deliveryId: delivery.id,
          })),
        });

        ingestLogger.info({ eventId: event.id, deliveries: deliveries.length }, 'event accepted with deliveries');
      } else {
        ingestLogger.info({ eventId: event.id }, 'event accepted with no matching destinations');
      }

      return event;
    });

    res.status(202).json({ id: created.id, status: 'accepted' });
  } catch (error) {
    next(error);
  }
});
