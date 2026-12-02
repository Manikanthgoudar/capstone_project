import { PrismaClient } from '@prisma/client';
import { sendPushNotification } from './pushService';
import { sendEmail } from './emailService';
import { sendSms } from './smsService';
import { getSocketServer } from '../socket';
import { Format } from './decisionEngine';
import { config } from '../config';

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
  // For IN_APP we track whether a socket client was actually reachable.
  let socketDelivered = false;

  try {
    if (channel === 'IN_APP') {
      const io = getSocketServer();
      if (io) {
        // Count the sockets in the user room before emitting
        const room = io.sockets.adapter.rooms.get(`user:${mr.recipientId}`);
        const roomSize = room ? room.size : 0;
        io.to(`user:${mr.recipientId}`).emit('message:new', {
          messageRecipientId: mr.id,
          messageId: mr.messageId,
          subject: mr.message.subject,
          body,
          format,
          priority: mr.message.priority,
          from: mr.message.sender.name,
          sentAt: new Date().toISOString(),
        });
        socketDelivered = roomSize > 0;
      }
      // IN_APP delivery succeeds at the transport layer even if no socket is
      // open — the queue will not retry it. Status is set to SENT (not DELIVERED).
      // The recipient confirms delivery via socket ACK when they come online.
      success = true;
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
      if (!config.smtp.configured) {
        throw new Error(
          'Email delivery is unavailable. Please configure SMTP credentials in Settings (server/.env → SMTP_USER + SMTP_PASS).'
        );
      }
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
    // For IN_APP: status is SENT regardless of socket presence.
    // DELIVERED is only set when the client confirms receipt via socket ACK.
    // For EMAIL/PUSH/SMS: SENT = provider accepted the submission. Actual delivery
    // confirmation is not reliably available (SMTP has no delivery confirmation).
    await prisma.messageRecipient.update({
      where: { id: messageRecipientId },
      data: {
        status: 'SENT',
        sentAt: new Date(),
        retryCount: attemptNumber,
        // For EMAIL, note that this is provider-accepted, not confirmed-delivered
        ...(channel === 'EMAIL' ? {
          decisionReason: (mr.decisionReason ?? '') +
            ' | Email accepted by provider — delivery to inbox unconfirmed (SMTP has no delivery receipt).',
        } : {}),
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
