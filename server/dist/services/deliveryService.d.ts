import { PrismaClient } from '@prisma/client';
export declare function deliverMessage(prisma: PrismaClient, messageRecipientId: string): Promise<void>;
export declare function markDelivered(prisma: PrismaClient, messageRecipientId: string): Promise<void>;
export declare function markRead(prisma: PrismaClient, messageRecipientId: string): Promise<void>;
//# sourceMappingURL=deliveryService.d.ts.map