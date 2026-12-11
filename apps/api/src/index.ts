import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import { app } from './app.js';

// Quando executado via tsx a partir de apps/api, dotenv carrega o .env local por padrão.
// No ambiente de testes/workspaces, preferimos o .env da raiz do monorepo.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.DATABASE_URL) {
  process.loadEnvFile?.(path.resolve(__dirname, '../../../../.env'));
}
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
