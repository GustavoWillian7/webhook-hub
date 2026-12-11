import {
  sign,
  classifyResponse,
  computeBackoff,
  MAX_ATTEMPTS,
  childLogger,
} from '@webhook-hub/shared';
import { prisma } from './prisma.js';

const DELIVERY_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BODY_LENGTH = 2048;

interface DeliveryResult {
  statusCode: number | null;
  durationMs: number;
  responseBody?: string;
  errorMessage?: string;
  retryAfterSeconds?: number;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

function truncateResponseBody(body: string): string {
  if (body.length <= MAX_RESPONSE_BODY_LENGTH) return body;
  return body.slice(0, MAX_RESPONSE_BODY_LENGTH);
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const parsed = Number(header);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return undefined;
}

export async function attemptDelivery(deliveryId: string): Promise<void> {
  const delivery = await prisma.delivery.findUnique({
    where: { id: deliveryId },
    include: {
      event: true,
      destination: true,
    },
  });

  if (!delivery) {
    childLogger({ deliveryId }).warn('delivery not found');
    return;
  }

  if (delivery.status === 'succeeded' || delivery.status === 'failed' || delivery.status === 'dead') {
    childLogger({ deliveryId, status: delivery.status }).info('delivery already finalized');
    return;
  }

  const event = delivery.event;
  const destination = delivery.destination;

  const log = childLogger({
    deliveryId,
    eventId: event.id,
    destinationUrl: destination.url,
    attempt: delivery.attemptCount + 1,
  });

  log.info('attempting delivery');

  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify(event.payload);
  const signature = sign(destination.signingSecret, body, timestamp);

  const start = Date.now();
  let result: DeliveryResult;

  try {
    const response = await fetchWithTimeout(
      destination.url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Signature': signature,
          'X-Webhook-Id': event.id,
          'X-Event-Id': event.externalId,
          'X-Event-Type': event.type,
        },
        body,
      },
      DELIVERY_TIMEOUT_MS,
    );

    const responseBody = truncateResponseBody(await response.text());
    const durationMs = Date.now() - start;

    result = {
      statusCode: response.status,
      durationMs,
      responseBody,
      retryAfterSeconds: parseRetryAfter(response.headers.get('retry-after')),
    };
  } catch (error) {
    const durationMs = Date.now() - start;
    result = {
      statusCode: null,
      durationMs,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }

  const classification = classifyResponse(result.statusCode, null);

  log.info(
    {
      statusCode: result.statusCode,
      durationMs: result.durationMs,
      classification,
    },
    'delivery response received',
  );

  await prisma.$transaction(async (tx) => {
    await tx.deliveryAttempt.create({
      data: {
        deliveryId: delivery.id,
        statusCode: result.statusCode,
        durationMs: result.durationMs,
        responseBody: result.responseBody,
        errorMessage: result.errorMessage,
      },
    });

    const newAttemptCount = delivery.attemptCount + 1;

    if (classification === 'success') {
      await tx.delivery.update({
        where: { id: delivery.id },
        data: { status: 'succeeded', attemptCount: newAttemptCount, nextAttemptAt: null },
      });
      log.info('delivery succeeded');
      return;
    }

    if (classification === 'fail' || newAttemptCount >= MAX_ATTEMPTS) {
      const finalStatus = classification === 'fail' ? 'failed' : 'dead';
      await tx.delivery.update({
        where: { id: delivery.id },
        data: {
          status: finalStatus,
          attemptCount: newAttemptCount,
          nextAttemptAt: null,
        },
      });
      log.warn({ finalStatus }, 'delivery finalized');
      return;
    }

    // classification === 'retry'
    const backoffSeconds = result.retryAfterSeconds ?? computeBackoff(newAttemptCount);
    const nextAttemptAt = new Date(Date.now() + backoffSeconds * 1000);

    await tx.delivery.update({
      where: { id: delivery.id },
      data: { status: 'pending', attemptCount: newAttemptCount, nextAttemptAt },
    });

    await tx.outboxMessage.create({
      data: { deliveryId: delivery.id },
    });

    log.info({ backoffSeconds, nextAttemptAt }, 'delivery scheduled for retry');
  });
}
