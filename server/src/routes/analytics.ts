import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth } from '../middleware/auth';
import { analyticsSchema } from '../validators/schemas';
import { ApiError } from '../middleware/errorHandler';

export function analyticsRoutes(prisma: PrismaClient): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req: Request, res: Response) => {
    const parsed = analyticsSchema.safeParse(req.query);
    if (!parsed.success) throw new ApiError(400, 'Invalid query');

    const { from, to } = parsed.data;
    const userId = req.user!.userId;

    const dateFilter = {
      ...(from ? { gte: new Date(from) } : {}),
      ...(to ? { lte: new Date(`${to}T23:59:59`) } : {}),
    };
    const hasDate = from || to;

    const baseWhere = {
      OR: [{ recipientId: userId }, { message: { senderId: userId } }],
      ...(hasDate ? { queuedAt: dateFilter } : {}),
    } as any;

    const [totalMessages, byStatus, byChannel, byNetworkState, attemptStats] = await Promise.all([
      prisma.messageRecipient.count({ where: baseWhere }),

      prisma.messageRecipient.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: true,
      }),

      prisma.messageRecipient.groupBy({
        by: ['channel'],
        where: { ...baseWhere, channel: { not: null } },
        _count: true,
      }),

      prisma.deviceContext.groupBy({
        by: ['networkState'],
        where: {
          userId,
          ...(hasDate ? { timestamp: dateFilter } : {}),
        },
        _count: true,
      }),

      // ── Honest attempt-based stats ──────────────────────────────────────
      // These are computed from DeliveryAttempt records (actual send attempts)
      // so they cannot be inflated by messages that were never really attempted.
      prisma.deliveryAttempt.groupBy({
        by: ['outcome'],
        where: {
          messageRecipient: {
            OR: [{ recipientId: userId }, { message: { senderId: userId } }],
            ...(hasDate ? { queuedAt: dateFilter } : {}),
          },
        },
        _count: true,
      }),
    ]);

    type StatusRow = { status: string; _count: number };
    type AttemptRow = { outcome: string; _count: number };

    const failedCount = (byStatus as StatusRow[]).find((s) => s.status === 'FAILED')?._count ?? 0;
    const deferredCount = (byStatus as StatusRow[]).find((s) => s.status === 'DEFERRED')?._count ?? 0;
    // "sentCount" = messages that at least reached the SENT state
    const sentCount = (byStatus as StatusRow[])
      .filter((s) => ['SENT', 'DELIVERED', 'READ'].includes(s.status))
      .reduce((a, b) => a + (b._count as number), 0);

    // ── Honest success-rate computation ─────────────────────────────────
    // Based on delivery attempts, not on message status alone.
    const totalAttempts = (attemptStats as AttemptRow[]).reduce((a, b) => a + (b._count as number), 0);
    const successAttempts = (attemptStats as AttemptRow[]).find((r) => r.outcome === 'SUCCESS')?._count ?? 0;
    const failAttempts = (attemptStats as AttemptRow[]).find((r) => r.outcome === 'FAILURE')?._count ?? 0;

    // If no attempts exist yet show null (displayed as "N/A" in the UI)
    const deliverySuccessRate = totalAttempts > 0
      ? Math.round((successAttempts / totalAttempts) * 100)
      : null;
    const failureRate = totalAttempts > 0
      ? Math.round((failAttempts / totalAttempts) * 100)
      : null;

    // Acknowledgement rate from messages that required it
    const [ackRequired, ackDone] = await Promise.all([
      prisma.messageRecipient.count({
        where: { ...baseWhere, message: { requireAcknowledgement: true } },
      }),
      prisma.messageRecipient.count({
        where: {
          ...baseWhere,
          message: { requireAcknowledgement: true },
          acknowledgedAt: { not: null },
        },
      }),
    ]);
    const acknowledgementRate = ackRequired > 0
      ? Math.round((ackDone / ackRequired) * 100)
      : null;

    // ── Confirmed delivered ──────────────────────────────────────────────
    const confirmedDelivered = (byStatus as StatusRow[])
      .filter((s) => ['DELIVERED', 'READ'].includes(s.status))
      .reduce((a, b) => a + (b._count as number), 0);

    const immediateCount = totalMessages - deferredCount;

    // Average delivery latency (sentAt - queuedAt) in ms
    const latencyRows = await prisma.messageRecipient.findMany({
      where: { ...baseWhere, sentAt: { not: null }, status: { not: 'FAILED' } },
      select: { queuedAt: true, sentAt: true },
      take: 1000,
    });
    const avgLatencyMs = latencyRows.length > 0
      ? Math.round(
          latencyRows.reduce(
            (acc, r) => acc + (r.sentAt!.getTime() - r.queuedAt!.getTime()), 0
          ) / latencyRows.length
        )
      : null;

    // Daily trend
    const trendFrom = from ? new Date(from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const trendRows = await prisma.messageRecipient.findMany({
      where: {
        OR: [{ recipientId: userId }, { message: { senderId: userId } }],
        queuedAt: { gte: trendFrom },
        ...(to ? { queuedAt: { lte: new Date(`${to}T23:59:59`) } } : {}),
      },
      select: { queuedAt: true, status: true },
      orderBy: { queuedAt: 'asc' },
    });

    const trendMap: Record<string, { sent: number; failed: number; deferred: number }> = {};
    for (const row of trendRows) {
      const day = row.queuedAt!.toISOString().slice(0, 10);
      if (!trendMap[day]) trendMap[day] = { sent: 0, failed: 0, deferred: 0 };
      if (['SENT', 'DELIVERED', 'READ'].includes(row.status)) trendMap[day].sent++;
      else if (row.status === 'FAILED') trendMap[day].failed++;
      else if (row.status === 'DEFERRED') trendMap[day].deferred++;
    }
    const trend = Object.entries(trendMap).map(([date, counts]) => ({ date, ...counts }));

    // Failure reasons
    const failureReasons = await prisma.messageRecipient.groupBy({
      by: ['lastError'],
      where: { ...baseWhere, status: 'FAILED', lastError: { not: null } },
      _count: true,
      orderBy: { _count: { lastError: 'desc' } },
      take: 10,
    });

    res.json({
      summary: {
        totalMessages,
        sentCount,
        confirmedDelivered,
        failedCount,
        deferredCount,
        immediateCount,
        // Honest attempt-based rates (null = no attempts yet → show N/A)
        deliverySuccessRate,
        failureRate,
        acknowledgementRate,
        ackRequired,
        ackDone,
        totalAttempts,
        successAttempts,
        failAttempts,
        // Keep legacy successRate for backward compat (now attempt-based too)
        successRate: deliverySuccessRate,
        avgLatencyMs,
      },
      byStatus: (byStatus as Array<{ status: string; _count: number }>)
        .map((s) => ({ name: s.status, value: s._count })),
      byChannel: (byChannel as Array<{ channel: string | null; _count: number }>)
        .map((c) => ({ name: c.channel ?? 'Unknown', value: c._count })),
      byNetworkState: (byNetworkState as Array<{ networkState: string; _count: number }>)
        .map((n) => ({ name: n.networkState, value: n._count })),
      trend,
      failureReasons: (failureReasons as Array<{ lastError: string | null; _count: number }>)
        .map((f) => ({ reason: f.lastError ?? 'Unknown', count: f._count })),
    });
  });

  // Overview counts (for the Overview page)
  router.get('/overview', async (req: Request, res: Response) => {
    const userId = req.user!.userId;

    const baseWhere = {
      OR: [{ recipientId: userId }, { message: { senderId: userId } }],
    } as any;

    const [totalSent, pending, failed, recentDecisions, deviceCount, attemptStats] =
      await Promise.all([
        prisma.messageRecipient.count({
          where: { ...baseWhere, status: { in: ['SENT', 'DELIVERED', 'READ'] } },
        }),
        prisma.messageRecipient.count({
          where: { ...baseWhere, status: { in: ['QUEUED', 'DEFERRED'] } },
        }),
        prisma.messageRecipient.count({
          where: { ...baseWhere, status: 'FAILED' },
        }),
        prisma.messageRecipient.findMany({
          where: baseWhere,
          orderBy: { queuedAt: 'desc' },
          take: 5,
          include: {
            message: { select: { subject: true, priority: true } },
            recipient: { select: { name: true } },
          },
        }),
        prisma.deviceContext.groupBy({
          by: ['userId'],
          where: { timestamp: { gte: new Date(Date.now() - 5 * 60 * 1000) } },
          _count: true,
        }),
        // Honest attempt-based stats for the overview
        prisma.deliveryAttempt.groupBy({
          by: ['outcome'],
          where: { messageRecipient: baseWhere },
          _count: true,
        }),
      ]);

    const totalMessages = totalSent + pending + failed;
    type AttemptRow = { outcome: string; _count: number };
    const totalAttempts = (attemptStats as AttemptRow[]).reduce((a, b) => a + (b._count as number), 0);
    const successAttempts = (attemptStats as AttemptRow[]).find((r) => r.outcome === 'SUCCESS')?._count ?? 0;

    // If no actual delivery attempts have been made, return null to show N/A
    const successRate = totalAttempts > 0
      ? Math.round((successAttempts / totalAttempts) * 100)
      : null;

    res.json({
      totalSent,
      pending,
      failed,
      successRate,
      devicesOnline: deviceCount.length,
      recentDecisions: recentDecisions.map((m) => ({
        id: m.id,
        subject: m.message.subject,
        recipient: m.recipient.name,
        priority: m.message.priority,
        status: m.status,
        channel: m.channel,
        reason: m.decisionReason,
        queuedAt: m.queuedAt,
      })),
    });
  });

  return router;
}
