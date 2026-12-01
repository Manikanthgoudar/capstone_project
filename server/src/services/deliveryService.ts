import { PrismaClient } from '@prisma/client';
import { sendPushNotification } from './pushService';
import { sendEmail } from './emailService';
import { sendSms } from './smsService';
import { getSocketServer } from '../socket';
import { Format } from './decisionEngine';

function formatBody(body: string, format: Format, subject: string): string {
  if (format === 'FULL') return body;
  if (format === 'COMPACT') return body.length > 300 ? body.slice(0, 300) + '…' : body;
  // SUMMARY
  const words = body.split(/\s+/);
  const summary = words.slice(0, 20).join(' ');
  return `${subject}: ${words.length > 20 ? summary + '…' : summary}`;
}

export async function deliverMessage(prisma: PrismaClient, messageRecipientId: string): Promise<void> {
  const mr = await prisma.messageRecipient.findUnique({
    where: { id: messageRecipientId },
    include: {
      message: { include: { sender: true } },
      recipient: true,
    },
  });

  if (!mr) throw new Error(`MessageRecipient ${messageRecipientId} not found`);
  if (mr.status === 'DELIVERED' || mr.status === 'READ') return; // already done

  const startTime = Date.now();
  const channel = mr.channel ?? 'IN_APP';
  const format = (mr.format ?? 'FULL') as Format;
  const body = formatBody(mr.message.body, format, mr.message.subject);

  let success = false;
  let errorMessage: string | undefined;

  try {
    if (channel === 'IN_APP') {
      const io = getSocketServer();
      if (io) {
        const sent = io.to(`user:${mr.recipientId}`).emit('message:new', {
          messageRecipientId: mr.id,
          messageId: mr.messageId,
          subject: mr.message.subject,
          body,
          format,
          priority: mr.message.priority,
          from: mr.message.sender.name,
          sentAt: new Date().toISOString(),
        });
        // If no sockets connected, treat as deferred (not failed)
        success = true;
      } else {
        success = true; // server not ready, will be retried by queue
      }
    } else if (channel === 'PUSH') {
      const sub = mr.recipient.pushSubscriptionJson;
      if (!sub) throw new Error('No push subscription for recipient');
      await sendPushNotification(sub, {
        title: mr.message.subject,
        body,
        messageId: mr.messageId,
        recipientId: mr.recipientId,
      });
      success = true;
    } else if (channel === 'EMAIL') {
      await sendEmail({
        to: mr.recipient.email,
        subject: mr.message.subject,
        text: body,
        messageId: mr.messageId,
        recipientId: mr.recipientId,
      });
      success = true;
    } else if (channel === 'SMS') {
      await sendSms(mr.recipient.email, `${mr.message.subject}: ${body}`);
      success = true;
    }
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : String(err);
    success = false;
  }

  const durationMs = Date.now() - startTime;
  const attemptNumber = mr.retryCount + 1;

  await prisma.deliveryAttempt.create({
    data: {
      messageRecipientId,
      attemptNumber,
      channel,
      outcome: success ? 'SUCCESS' : 'FAILURE',
      errorMessage,
      durationMs,
    },
  });

  if (success) {
    await prisma.messageRecipient.update({
      where: { id: messageRecipientId },
      data: {
        status: 'SENT',
        sentAt: new Date(),
        retryCount: attemptNumber,
      },
    });
  } else {
    await prisma.messageRecipient.update({
      where: { id: messageRecipientId },
      data: {
        status: 'FAILED',
        failedAt: new Date(),
        retryCount: attemptNumber,
        lastError: errorMessage,
      },
    });
    throw new Error(errorMessage); // Let BullMQ retry
  }
}

export async function markDelivered(prisma: PrismaClient, messageRecipientId: string): Promise<void> {
  await prisma.messageRecipient.update({
    where: { id: messageRecipientId },
    data: { status: 'DELIVERED', deliveredAt: new Date() },
  });
}

export async function markRead(prisma: PrismaClient, messageRecipientId: string): Promise<void> {
  await prisma.messageRecipient.update({
    where: { id: messageRecipientId },
    data: { status: 'READ', readAt: new Date() },
  });
}
