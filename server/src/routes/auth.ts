import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { signUpSchema, signInSchema } from '../validators/schemas';
import { signToken, requireAuth } from '../middleware/auth';
import { ApiError } from '../middleware/errorHandler';
import { authLimiter } from '../middleware/rateLimiter';
import { config } from '../config';

export function authRoutes(prisma: PrismaClient): Router {
  const router = Router();

  router.post('/signup', authLimiter, async (req: Request, res: Response) => {
    const parsed = signUpSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ApiError(400, 'Invalid sign-up data', parsed.error.flatten());
    }
    const { name, email, password, timezone } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ApiError(409, 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    const user = await prisma.user.create({
      data: { name, email, passwordHash, timezone },
    });

    // Default retention setting
    await prisma.dataRetentionSetting.create({ data: { userId: user.id } });

    const token = signToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    res.status(201).json({
      token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role, timezone: user.timezone },
    });
  });

  router.post('/signin', authLimiter, async (req: Request, res: Response) => {
    const parsed = signInSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ApiError(400, 'Invalid sign-in data', parsed.error.flatten());
    }
    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new ApiError(401, 'Invalid email or password');

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new ApiError(401, 'Invalid email or password');

    const token = signToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role, timezone: user.timezone },
    });
  });

  router.get('/me', requireAuth, async (req: Request, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, email: true, name: true, role: true, timezone: true, createdAt: true },
    });
    if (!user) throw new ApiError(404, 'User not found');
    res.json({ user });
  });

  return router;
}
