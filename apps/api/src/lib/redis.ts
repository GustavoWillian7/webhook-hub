import { Redis } from 'ioredis';

export const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  connectTimeout: 1500,
  maxRetriesPerRequest: 0,
  enableOfflineQueue: false,
  lazyConnect: true,
});

// Erros de conexão são verificados explicitamente no healthcheck.
redis.on('error', () => {
  // ignorado: o estado é avaliado por ping/pong
});
