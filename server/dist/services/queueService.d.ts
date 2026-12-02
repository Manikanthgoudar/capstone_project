import { Queue, Worker } from 'bullmq';
import { PrismaClient } from '@prisma/client';
export declare const deliveryQueue: Queue<any, any, string, any, any, string>;
export declare function enqueueDelivery(messageRecipientId: string, delay?: number): Promise<void>;
export declare function startWorker(prisma: PrismaClient): Worker;
//# sourceMappingURL=queueService.d.ts.map