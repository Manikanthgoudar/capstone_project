import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth } from '../middleware/auth';
import { ApiError } from '../middleware/errorHandler';
import { sendMessageSchema } from '../validators/schemas';
import { evaluateDecision, Priority } from '../services/decisionEngine';
import { loadThresholds } from '../services/contextClassifier';
import { enqueueDelivery } from '../services/queueService';

export function messageRoutes(prisma: PrismaClient): Router {
  const router = Router();
  router.use(requireAuth);

  // List users (for recipient selection)
  router.get('/users', async (req: Request, res: Response) => {
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
    res.json({ users });
  });

  router.post('/', async (req: Request, res: Response) => {
    const parsed = sendMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ApiError(400, 'Invalid message data', parsed.error.flatten());
    }
    const { subject, body, recipientIds, guestEmails, priority, mediaUrl } = parsed.data;

    // Validate registered recipient IDs
    const registeredRecipients = recipientIds.length
      ? await prisma.user.findMany({
          where: { id: { in: recipientIds } },
          select: { id: true, name: true },
        })
      : [];
    if (registeredRecipients.length !== recipientIds.length) {
      throw new ApiError(400, 'One or more recipients not found');
    }

    // Resolve guest emails → upsert a lightweight user record so delivery works
    const guestIds: string[] = [];
    for (const email of guestEmails) {
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        // Already registered — just add their id (avoid duplicates)
        if (!recipientIds.includes(existing.id)) guestIds.push(existing.id);
      } else {
        // Create a placeholder account so the message recipient row is valid.
        // They can claim their account later via sign-up with the same email.
        const guest = await prisma.user.create({
          data: {
            email,
            name: email.split('@')[0],
            passwordHash: '', // placeholder — cannot log in until they set a password
            role: 'user',
          },
        });
        guestIds.push(guest.id);
      }
    }

    const allRecipientIds = [...new Set([...recipientIds, ...guestIds])];

    const message = await prisma.message.create({
      data: {
        senderId: req.user!.userId,
        subject,
        body,
        mediaUrl,
        priority,
        recipients: {
          create: allRecipientIds.map((rid) => ({
            recipientId: rid,
            status: 'QUEUED',
            decisionReason: 'Awaiting decision engine',
          })),
        },
      },
      include: { recipients: true },
    });

    const results = [];

    for (const mr of message.recipients) {
      // Load recipient's latest context
      const latestCtx = await prisma.deviceContext.findFirst({
        where: { userId: mr.recipientId },
        orderBy: { timestamp: 'desc' },
      });

      const thresholds = await loadThresholds(prisma, mr.recipientId);

      const classified = latestCtx
        ? {
            networkState: latestCtx.networkState,
            batteryState: latestCtx.batteryState,
            activityState: latestCtx.activityState,
            timeWindow: latestCtx.timeWindow,
            isOnline: latestCtx.isOnline,
            localHour: latestCtx.localHour,
            timezone: latestCtx.timezone,
          }
        : null;

      const policies = await prisma.deliveryPolicy.findMany({
        where: { enabled: true, ownerId: mr.recipientId },
        orderBy: { sortOrder: 'desc' },
      });

      let decision: ReturnType<typeof evaluateDecision>;
      if (classified) {
        decision = evaluateDecision(
          classified as Parameters<typeof evaluateDecision>[0],
          priority as Priority,
          thresholds,
          policies
        );
      } else {
        // No context at all — treat as unknown but online with strong network defaults
        decision = evaluateDecision(
          {
            networkState: 'MODERATE',
            batteryState: 'HEALTHY',
            activityState: 'ACTIVE',
            timeWindow: 'WORKING_HOURS',
            isOnline: true,
            localHour: new Date().getHours(),
            timezone: 'UTC',
          },
          priority as Priority,
          thresholds,
          policies
        );
        decision.reason = 'No context data yet — ' + decision.reason.toLowerCase();
      }

      const timing = decision.timing;
      const status = timing === 'IMMEDIATE' ? 'QUEUED' : 'DEFERRED';

      const updated = await prisma.messageRecipient.update({
        where: { id: mr.id },
        data: {
          status,
          channel: decision.channel,
          format: decision.format,
          decisionReason: decision.reason,
        },
      });

      if (status === 'QUEUED') {
        await enqueueDelivery(mr.id);
      } else if (decision.deferUntil) {
        const delay = decision.deferUntil.getTime() - Date.now();
        await enqueueDelivery(mr.id, Math.max(delay, 0));
      } else {
        // Deferred without explicit time, retry in 5 min
        await enqueueDelivery(mr.id, 5 * 60 * 1000);
      }

      results.push({
        recipientId: updated.recipientId,
        status: updated.status,
        decision,
      });
    }

    res.status(201).json({
      message: {
        id: message.id,
        subject: message.subject,
        priority: message.priority,
      },
      results,
    });
  });

  // My inbox (messages sent to me)
  router.get('/inbox', async (req: Request, res: Response) => {
    const items = await prisma.messageRecipient.findMany({
      where: { recipientId: req.user!.userId },
      orderBy: { queuedAt: 'desc' },
      take: 50,
      include: {
        message: { select: { id: true, subject: true, body: true, priority: true, sender: { select: { name: true } } } },
      },
    });
    res.json({ items });
  });

  // Mark read
  router.post('/:messageRecipientId/read', async (req: Request, res: Response) => {
    const mr = await prisma.messageRecipient.findUnique({
      where: { id: req.params.messageRecipientId },
    });
    if (!mr || mr.recipientId !== req.user!.userId) {
      throw new ApiError(404, 'Message not found');
    }
    const updated = await prisma.messageRecipient.update({
      where: { id: mr.id },
      data: { status: 'READ', readAt: new Date() },
    });
    res.json({ messageRecipient: updated });
  });

  return router;
}
