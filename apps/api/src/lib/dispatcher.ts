import { prisma } from './prisma.js';
import { deliveryQueue } from './queue.js';
import { logger } from '@webhook-hub/shared';

const DISPATCH_INTERVAL_MS = 1000;
const DISPATCH_BATCH_SIZE = 100;

let isRunning = false;
let timer: ReturnType<typeof setInterval> | null = null;

/**
 * Lê mensagens do outbox e enfileira no BullMQ.
 * Usa FOR UPDATE SKIP LOCKED para evitar concorrência entre múltiplas instâncias.
 * O jobId é o id da Delivery, evitando duplicatas.
 */
export async function dispatchOutbox(): Promise<number> {
  try {
    const count = await prisma.$transaction(async (tx) => {
      const messages = await tx.$queryRaw<Array<{ id: string; deliveryId: string }>>`
        SELECT id, "deliveryId"
        FROM "OutboxMessage"
        ORDER BY "createdAt" ASC
        LIMIT ${DISPATCH_BATCH_SIZE}
        FOR UPDATE SKIP LOCKED
      `;

      if (messages.length === 0) return 0;

      const jobs = messages.map((message) => ({
        name: 'deliver',
        data: { deliveryId: message.deliveryId },
        opts: { jobId: message.deliveryId },
      }));

      await deliveryQueue.addBulk(jobs);

      await tx.outboxMessage.deleteMany({
        where: {
          id: { in: messages.map((m) => m.id) },
        },
      });

      return messages.length;
    });

    if (count > 0) {
      logger.info({ dispatched: count }, 'dispatched outbox messages');
    }
    return count;
  } catch (error) {
    logger.warn({ error: (error as Error).message }, 'outbox dispatch failed');
    throw error;
  }
}

export function startDispatcher(): void {
  if (isRunning) return;
  isRunning = true;
  logger.info('dispatcher started');

  // Dispara uma primeira rodada imediatamente e depois a cada intervalo.
  dispatchOutbox().catch(() => {
    // Erros de conexão são esperados se o Redis estiver fora.
    // O próximo ciclo tenta de novo.
  });

  timer = setInterval(() => {
    dispatchOutbox().catch(() => {
      // Idem: não quebra o laço por erro transitório.
    });
  }, DISPATCH_INTERVAL_MS);
}

export async function stopDispatcher(): Promise<void> {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  isRunning = false;

  // Tenta despachar o último lote antes de fechar a fila.
  try {
    await dispatchOutbox();
  } catch {
    // Se falhar, a mensagem permanece no outbox para a próxima execução.
  }

  await deliveryQueue.close();
  logger.info('dispatcher stopped');
}
