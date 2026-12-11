import 'dotenv/config';
import { app } from './app.js';
import { dbPool } from './lib/db.js';
import { redis } from './lib/redis.js';

const PORT = Number(process.env.PORT || 3001);

const server = app.listen(PORT, () => {
  console.log(`API listening on port ${PORT}`);
});

async function shutdown(): Promise<void> {
  server.close(async () => {
    await dbPool.end();
    await redis.quit();
    console.log('Shutdown complete');
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
