import { Router, Request, Response } from 'express';
import { PrismaClient, Prisma } from '@prisma/client';
import { requireAuth } from '../middleware/auth';
import { ApiError } from '../middleware/errorHandler';
import { paginationSchema } from '../validators/schemas';

export function trackingRoutes(prisma: PrismaClient): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req: Request, res: Response) => {
    const parsed = paginationSchema.safeParse(req.query);
    if (!parsed.success) {
      throw new ApiError(400, 'Invalid query parameters', parsed.error.flatten());
    }
    const { page, pageSize, status, channel, priority, search, from, to } = parsed.data;
    const userId = req.user!.userId;

    const where: Prisma.MessageRecipientWhereInput = {
      OR: [{ recipientId: userId }, { message: { senderId: userId } }],
    };

    if (status) where.status = status;
    if (channel) where.channel = channel;
    if (priority) where.message = { ...where.message as object, priority };

    if (from || to) {
      const queuedAt: Record<string, Date> = {};
      if (from) queuedAt.gte = new Date(from);
      if (to) queuedAt.lte = new Date(`${to}T23:59:59`);
      where.queuedAt = queuedAt as any;
    }

    if (search) {
      where.message = {
        ...(where.message as object),
        OR: [
          { subject: { contains: search, mode: 'insensitive' } },
          { body: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const [total, items] = await Promise.all([
      prisma.messageRecipient.count({ where }),
      prisma.messageRecipient.findMany({
        where,
        orderBy: { queuedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          message: {
            select: {
              id: true, subject: true, priority: true, createdAt: true,
              requireAcknowledgement: true, requiredAcknowledgement: true, ackDeadlineMinutes: true,
              sender: { select: { id: true, name: true } },
            },
          },
          recipient: { select: { id: true, name: true, email: true } },
          attempts: { orderBy: { attemptNumber: 'asc' } },
        },
      }),
    ]);

    res.json({ total, page, pageSize, items });
  });

  // CSV export
  router.get('/export', async (req: Request, res: Response) => {
    const userId = req.user!.userId;
    const where: Prisma.MessageRecipientWhereInput = {
      OR: [{ recipientId: userId }, { message: { senderId: userId } }],
    };

    const items = await prisma.messageRecipient.findMany({
      where,
      orderBy: { queuedAt: 'desc' },
      take: 10000,
      include: {
        message: {
          select: {
            subject: true, priority: true,
            sender: { select: { name: true } },
          },
        },
        recipient: { select: { name: true, email: true } },
      },
    });

    const header = [
      'Message ID', 'Subject', 'Sender', 'Recipient', 'Priority', 'Channel',
      'Format', 'Status', 'Reason', 'Attempts', 'Queued At', 'Sent At',
      'Delivered At', 'Read At', 'Failed At', 'Last Error',
    ].join(',');

    const csvEscape = (val: unknown): string => {
      if (val == null) return '';
      const s = String(val).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = items.map((it) =>
      [
        it.messageId, it.message.subject, it.message.sender.name, it.recipient.name,
        it.message.priority, it.channel, it.format, it.status, it.decisionReason,
        it.retryCount, it.queuedAt?.toISOString(), it.sentAt?.toISOString(),
        it.deliveredAt?.toISOString(), it.readAt?.toISOString(), it.failedAt?.toISOString(),
        it.lastError,
      ].map(csvEscape).join(',')
    );

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="delivery-log.csv"');
    res.send([header, ...rows].join('\n'));
  });

  // Detail for a single messageRecipient (status timeline)
  router.get('/:id', async (req: Request, res: Response) => {
    const mr = await prisma.messageRecipient.findUnique({
      where: { id: req.params.id },
      include: {
        message: {
          select: {
            id: true, subject: true, body: true, priority: true, mediaUrl: true, createdAt: true,
            requireAcknowledgement: true, requiredAcknowledgement: true, ackDeadlineMinutes: true,
            sender: { select: { id: true, name: true } },
          },
        },
        recipient: { select: { id: true, name: true, email: true } },
        attempts: { orderBy: { attemptNumber: 'asc' } },
        acknowledgements: { orderBy: { respondedAt: 'asc' } },
      },
    });

    if (!mr) throw new ApiError(404, 'Message not found');

    // Only sender or recipient can view
    if (mr.recipientId !== req.user!.userId && mr.message.sender.id !== req.user!.userId) {
      throw new ApiError(403, 'Forbidden');
    }

    res.json({ messageRecipient: mr });
  });

  return router;
}
