import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn, type ChildProcess } from 'child_process';
import { app } from './app.js';
import { dbPool } from './lib/db.js';
import { redis } from './lib/redis.js';
import { startDispatcher, stopDispatcher } from './lib/dispatcher.js';
import { logger } from '@webhook-hub/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.DATABASE_URL) {
  process.loadEnvFile?.(path.resolve(__dirname, '../../../../.env'));
}

const RUN_MODE = process.env.RUN_MODE || 'api';
const PORT = Number(process.env.PORT || 3001);

let workerProcess: ChildProcess | null = null;

function startWorker(): void {
  if (RUN_MODE !== 'all') return;

  const workerPath = path.resolve(__dirname, '../../worker/dist/index.js');
  workerProcess = spawn('node', [workerPath], {
    stdio: 'inherit',
    env: process.env,
    detached: false,
  });

  logger.info({ pid: workerProcess.pid }, 'worker process started');

  workerProcess.on('exit', (code, signal) => {
    logger.warn({ code, signal }, 'worker process exited');
    workerProcess = null;
  });
}

async function stopWorker(): Promise<void> {
  if (!workerProcess) return;

  workerProcess.kill('SIGTERM');

  await new Promise<void>((resolve) => {
    const timeout = setTimeout(() => {
      workerProcess?.kill('SIGKILL');
      resolve();
    }, 5000);

    workerProcess?.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

function shutdown(signal: string): () => void {
  return () => {
    logger.info({ signal, runMode: RUN_MODE }, 'Received shutdown signal, closing server');

    server.close(async () => {
      logger.info('Server closed, stopping dispatcher');
      await stopDispatcher();
      logger.info('Dispatcher stopped, stopping worker');
      await stopWorker();
      logger.info('Worker stopped, closing database pool');
      await dbPool.end();
      logger.info('Database pool closed, closing redis');
      await redis.quit();
      logger.info('Shutdown complete');
      process.exitCode = 0;
    });
  };
}

const server = app.listen(PORT, () => {
  logger.info({ port: PORT, runMode: RUN_MODE }, 'API listening');
  startDispatcher();
  startWorker();
});

process.on('SIGTERM', shutdown('SIGTERM'));
process.on('SIGINT', shutdown('SIGINT'));
