import { Queue, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config';
import { PrismaClient } from '@prisma/client';
import { deliverMessage } from './deliveryService';

const connection = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });

export const deliveryQueue = new Queue('delivery', {
  connection,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 30_000 },
    removeOnComplete: 100,
    removeOnFail: 500,
  },
});

export async function enqueueDelivery(
  messageRecipientId: string,
  delay?: number
): Promise<void> {
  await deliveryQueue.add(
    'deliver',
    { messageRecipientId },
    { delay: delay ?? 0 }
  );
}

export function startWorker(prisma: PrismaClient): Worker {
  const worker = new Worker(
    'delivery',
    async (job: Job<{ messageRecipientId: string }>) => {
      await deliverMessage(prisma, job.data.messageRecipientId);
    },
    { connection }
  );

  worker.on('failed', (job, err) => {
    console.error(`[queue] Job ${job?.id} failed:`, err.message);
  });

  worker.on('completed', (job) => {
    console.log(`[queue] Job ${job.id} completed`);
  });

  return worker;
}
