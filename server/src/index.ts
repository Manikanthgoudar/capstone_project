import http from 'http';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app';
import { initSocketServer } from './socket';
import { startWorker } from './services/queueService';
import { config } from './config';

async function main() {
  // Prevent unhandled promise rejections from crashing the process.
  // Express async routes that throw should use asyncHandler or call next(err);
  // this is a final safety net.
  process.on('unhandledRejection', (reason) => {
    console.error('[server] Unhandled rejection (non-fatal):', reason);
  });

  const prisma = new PrismaClient();

  try {
    await prisma.$connect();
    console.log('[db] Connected to PostgreSQL');
  } catch (err) {
    console.error('[db] Failed to connect:', err);
    process.exit(1);
  }

  const app = createApp(prisma);
  const httpServer = http.createServer(app);

  initSocketServer(httpServer, prisma);
  console.log('[ws] Socket.IO server initialized');

  const worker = startWorker(prisma);
  console.log('[queue] BullMQ worker started');

  httpServer.listen(config.port, () => {
    console.log(`[server] Running on http://localhost:${config.port}`);
  });

  async function shutdown() {
    console.log('[server] Shutting down...');
    await worker.close();
    await prisma.$disconnect();
    process.exit(0);
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[server] Fatal error:', err);
  process.exit(1);
});
