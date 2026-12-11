import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import { app } from './app.js';
import { dbPool } from './lib/db.js';
import { redis } from './lib/redis.js';
import { startDispatcher, stopDispatcher } from './lib/dispatcher.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.DATABASE_URL) {
  process.loadEnvFile?.(path.resolve(__dirname, '../../../../.env'));
}

const PORT = Number(process.env.PORT || 3001);

const server = app.listen(PORT, () => {
  console.log(`API listening on port ${PORT}`);
  startDispatcher();
});

async function shutdown(): Promise<void> {
  server.close(async () => {
    await stopDispatcher();
    await dbPool.end();
    await redis.quit();
    console.log('Shutdown complete');
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
