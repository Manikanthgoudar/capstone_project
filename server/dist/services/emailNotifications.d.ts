import { PrismaClient } from '@prisma/client';
export declare function emailNotificationsEnabled(): boolean;
/** Send the message body to the recipient's real email address (e.g. their Gmail). */
export declare function emailRecipientCopy(prisma: PrismaClient, messageRecipientId: string): Promise<boolean>;
/** Notify the sender at their own registered email that the message was dispatched. */
export declare function notifySenderOfSend(prisma: PrismaClient, messageRecipientId: string): Promise<boolean>;
/** Notify the sender by email when a recipient acknowledges a message. */
export declare function notifySenderOfAcknowledgement(prisma: PrismaClient, messageRecipientId: string, response: string, note?: string | null): Promise<boolean>;
//# sourceMappingURL=emailNotifications.d.ts.map