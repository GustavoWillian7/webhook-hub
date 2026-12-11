import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const storefront = await prisma.source.upsert({
    where: { slug: 'storefront' },
    update: {},
    create: {
      slug: 'storefront',
      name: 'Loja virtual',
      signingSecret: 'storefront-secret-development-only',
    },
  });

  const paymentGateway = await prisma.source.upsert({
    where: { slug: 'payment-gateway' },
    update: {},
    create: {
      slug: 'payment-gateway',
      name: 'Gateway de pagamento',
      signingSecret: 'payment-gateway-secret-development-only',
    },
  });

  const sources = [storefront, paymentGateway];

  const destinations = [
    {
      name: 'Sistema de pedidos',
      url: 'http://localhost:4001/webhooks/orders',
      filterTypes: ['order.created', 'order.updated'],
      sourceId: storefront.id,
    },
    {
      name: 'Sistema de faturamento',
      url: 'http://localhost:4002/webhooks/billing',
      filterTypes: ['order.created', 'payment.paid'],
      sourceId: storefront.id,
    },
    {
      name: 'Sistema de notificações',
      url: 'http://localhost:4003/webhooks/notifications',
      filterTypes: ['payment.*'],
      sourceId: paymentGateway.id,
    },
  ];

  for (const data of destinations) {
    const existing = await prisma.destination.findFirst({
      where: { sourceId: data.sourceId, url: data.url },
      select: { id: true },
    });

    const signingSecret = `${data.name.toLowerCase().replace(/\s+/g, '-')}-secret-dev`;

    if (existing) {
      await prisma.destination.update({
        where: { id: existing.id },
        data: {},
      });
    } else {
      await prisma.destination.create({
        data: {
          ...data,
          signingSecret,
        },
      });
    }
  }

  console.log(`Seeded ${sources.length} sources and ${destinations.length} destinations.`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
