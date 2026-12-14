import request from 'supertest';
import crypto from 'crypto';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

const ADMIN_KEY = process.env.ADMIN_API_KEY ?? '';

async function cleanup(): Promise<void> {
  await prisma.deliveryAttempt.deleteMany();
  await prisma.outboxMessage.deleteMany();
  await prisma.delivery.deleteMany();
  await prisma.event.deleteMany();
  await prisma.destination.deleteMany();
  await prisma.source.deleteMany();
}

async function createDeadDelivery(suffix: string = crypto.randomUUID()): Promise<{
  sourceId: string;
  destinationId: string;
  eventId: string;
  deliveryId: string;
}> {
  const source = await prisma.source.create({
    data: { slug: `source-${suffix}`, name: 'Source Dead', signingSecret: 'secret' },
  });

  const destination = await prisma.destination.create({
    data: {
      sourceId: source.id,
      name: 'Destination Dead',
      url: 'http://example.com/dead',
      signingSecret: 'secret',
    },
  });

  const event = await prisma.event.create({
    data: {
      sourceId: source.id,
      externalId: `evt-${suffix}`,
      type: 'order.created',
      payload: {},
    },
  });

  const delivery = await prisma.delivery.create({
    data: {
      eventId: event.id,
      destinationId: destination.id,
      status: 'dead',
      attemptCount: 5,
    },
  });

  return {
    sourceId: source.id,
    destinationId: destination.id,
    eventId: event.id,
    deliveryId: delivery.id,
  };
}

describe('GET /admin/deliveries/dead', () => {
  beforeEach(async () => {
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('lista apenas entregas com status dead', async () => {
    const { sourceId: _sourceId, destinationId, deliveryId } = await createDeadDelivery('dead-test');

    const _source2 = await prisma.source.create({
      data: { slug: 'source-pending', name: 'Source Pending', signingSecret: 'secret' },
    });
    const destination2 = await prisma.destination.create({
      data: {
        sourceId: _source2.id,
        name: 'Destination Pending',
        url: 'http://example.com/pending',
        signingSecret: 'secret',
      },
    });
    const event2 = await prisma.event.create({
      data: {
        sourceId: _source2.id,
        externalId: 'evt-pending-1',
        type: 'order.created',
        payload: {},
      },
    });
    await prisma.delivery.create({
      data: {
        eventId: event2.id,
        destinationId: destination2.id,
        status: 'pending',
        attemptCount: 0,
      },
    });

    const response = await request(app)
      .get('/admin/deliveries/dead')
      .set('X-Admin-Key', ADMIN_KEY);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(deliveryId);
    expect(response.body.data[0].destinationId).toBe(destinationId);
    expect(response.body.data[0].destination.name).toBe('Destination Dead');
  });

  it('filtra por sourceId e destinationId', async () => {
    const { sourceId, destinationId, deliveryId } = await createDeadDelivery('filter-a');
    await createDeadDelivery('filter-b'); // outra source/destination

    const response = await request(app)
      .get('/admin/deliveries/dead')
      .query({ sourceId, destinationId })
      .set('X-Admin-Key', ADMIN_KEY);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(deliveryId);
  });

  it('retorna 401 sem a chave de admin', async () => {
    const response = await request(app).get('/admin/deliveries/dead');

    expect(response.status).toBe(401);
  });
});
