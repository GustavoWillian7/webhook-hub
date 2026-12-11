import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import { app } from './app.js';
import { dbPool } from './lib/db.js';
import { redis } from './lib/redis.js';
import { startDispatcher, stopDispatcher } from './lib/dispatcher.js';
import { logger } from '@webhook-hub/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.DATABASE_URL) {
  process.loadEnvFile?.(path.resolve(__dirname, '../../../../.env'));
}

const PORT = Number(process.env.PORT || 3001);

const server = app.listen(PORT, () => {
  logger.info({ port: PORT }, 'API listening');
  startDispatcher();
});

function shutdown(signal: string): () => void {
  return () => {
    logger.info({ signal }, 'Received shutdown signal, closing server');

    server.close(async () => {
      logger.info('Server closed, stopping dispatcher');
      await stopDispatcher();
      logger.info('Dispatcher stopped, closing database pool');
      await dbPool.end();
      logger.info('Database pool closed, closing redis');
      await redis.quit();
      logger.info('Shutdown complete');
      process.exitCode = 0;
    });
  };
}

process.on('SIGTERM', shutdown('SIGTERM'));
process.on('SIGINT', shutdown('SIGINT'));
