import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth } from '../middleware/auth';
import { ApiError } from '../middleware/errorHandler';

export function contextRoutes(prisma: PrismaClient): Router {
  const router = Router();
  router.use(requireAuth);

  // Get latest context for the current user
  router.get('/latest', async (req: Request, res: Response) => {
    const ctx = await prisma.deviceContext.findFirst({
      where: { userId: req.user!.userId },
      orderBy: { timestamp: 'desc' },
    });
    res.json({ context: ctx ?? null });
  });

  // Get context history (last N entries)
  router.get('/history', async (req: Request, res: Response) => {
    const limit = Math.min(parseInt(req.query.limit as string ?? '50'), 200);
    const rows = await prisma.deviceContext.findMany({
      where: { userId: req.user!.userId },
      orderBy: { timestamp: 'desc' },
      take: limit,
    });
    res.json({ history: rows.reverse() });
  });

  // Get context for a specific user (admin or self)
  router.get('/user/:userId', async (req: Request, res: Response) => {
    const { userId } = req.params;
    if (userId !== req.user!.userId && req.user!.role !== 'admin') {
      throw new ApiError(403, 'Forbidden');
    }
    const ctx = await prisma.deviceContext.findFirst({
      where: { userId },
      orderBy: { timestamp: 'desc' },
    });
    res.json({ context: ctx ?? null });
  });

  return router;
}
