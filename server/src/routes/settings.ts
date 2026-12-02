import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { requireAuth } from '../middleware/auth';
import { ApiError } from '../middleware/errorHandler';
import { profileSchema, thresholdSchema, retentionSchema } from '../validators/schemas';
import { DEFAULT_THRESHOLDS } from '../services/contextClassifier';
import { sendEmail, verifySMTPConnection, resetTransport } from '../services/emailService';
import { config } from '../config';

export function settingsRoutes(prisma: PrismaClient): { router: Router; emailTrackingRouter: Router } {
  const router = Router();
  router.use(requireAuth);

  // Channel capability info
  router.get('/channels', async (_req: Request, res: Response) => {
    res.json({
      channels: {
        inApp: { available: true, configured: true },
        push: { available: true, configured: config.vapid.configured },
        email: {
          available: true,
          configured: config.smtp.configured,
          host: config.smtp.configured ? config.smtp.host : null,
          user: config.smtp.configured ? config.smtp.user : null,
        },
        sms: { available: true, configured: config.twilio.configured },
      },
    });
  });

  // Verify SMTP and send a test email to the signed-in user
  router.post('/test-email', async (req: Request, res: Response) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) throw new ApiError(404, 'User not found');

    // Step 1: verify credentials with SMTP EHLO/AUTH before sending
    const verify = await verifySMTPConnection();
    if (!verify.ok) {
      throw new ApiError(400, verify.error ?? 'SMTP verification failed');
    }

    // Step 2: send the actual test email
    try {
      await sendEmail({
        to: user.email,
        subject: '[CAMD] Test email — delivery is working',
        text:
          'This is a test email from the CAMD Framework.\n\n' +
          'If you received this, Gmail SMTP is correctly configured and real email delivery is active.',
        html: `<div style="font-family:Segoe UI,Arial,sans-serif;padding:20px;border:1px solid #e2e8f0;border-radius:12px;max-width:520px">
          <h2 style="color:#14b8a6;margin-top:0">CAMD — email delivery is working ✔</h2>
          <p>Gmail SMTP is configured correctly.</p>
          <p>Every message you send will now be emailed to the recipient's real Gmail address, and delivery / acknowledgement notifications will arrive in your inbox.</p>
          <p style="font-size:12px;color:#94a3b8">Sent at ${new Date().toISOString()}</p>
        </div>`,
      });
      res.json({ sent: true, to: user.email, testedAt: new Date().toISOString() });
    } catch (err) {
      throw new ApiError(502, `Test email failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  // Profile
  router.get('/profile', async (req: Request, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, email: true, name: true, timezone: true, role: true, createdAt: true },
    });
    if (!user) throw new ApiError(404, 'User not found');
    res.json({ user });
  });

  router.put('/profile', async (req: Request, res: Response) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) throw new ApiError(400, 'Invalid data', parsed.error.flatten());

    const { name, timezone, currentPassword, newPassword } = parsed.data;
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) throw new ApiError(404, 'User not found');

    const updateData: Record<string, unknown> = {};
    if (name) updateData.name = name;
    if (timezone) updateData.timezone = timezone;

    if (newPassword) {
      if (!currentPassword) throw new ApiError(400, 'Current password is required');
      const ok = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!ok) throw new ApiError(401, 'Current password is incorrect');
      updateData.passwordHash = await bcrypt.hash(newPassword, config.bcryptRounds);
    }

    const updated = await prisma.user.update({
      where: { id: req.user!.userId },
      data: updateData,
      select: { id: true, email: true, name: true, timezone: true, role: true },
    });
    res.json({ user: updated });
  });

  // Thresholds
  router.get('/thresholds', async (req: Request, res: Response) => {
    const rows = await prisma.thresholdConfig.findMany({ where: { userId: req.user!.userId } });
    const merged = { ...DEFAULT_THRESHOLDS };
    for (const row of rows) {
      const key = row.key as keyof typeof DEFAULT_THRESHOLDS;
      const val = parseFloat(row.value);
      if (!isNaN(val)) merged[key] = val;
    }
    res.json({ thresholds: merged });
  });

  router.put('/thresholds', async (req: Request, res: Response) => {
    const parsed = thresholdSchema.safeParse(req.body);
    if (!parsed.success) throw new ApiError(400, 'Invalid threshold data', parsed.error.flatten());

    const { key, value } = parsed.data;
    const row = await prisma.thresholdConfig.upsert({
      where: { userId_key: { userId: req.user!.userId, key } },
      create: { userId: req.user!.userId, key, value },
      update: { value },
    });
    res.json({ threshold: row });
  });

  router.put('/thresholds/bulk', async (req: Request, res: Response) => {
    const entries = req.body as Array<{ key: string; value: string }>;
    if (!Array.isArray(entries)) throw new ApiError(400, 'Expected array');

    for (const entry of entries) {
      const parsed = thresholdSchema.safeParse(entry);
      if (!parsed.success) continue;
      await prisma.thresholdConfig.upsert({
        where: { userId_key: { userId: req.user!.userId, key: parsed.data.key } },
        create: { userId: req.user!.userId, key: parsed.data.key, value: parsed.data.value },
        update: { value: parsed.data.value },
      });
    }
    res.json({ ok: true });
  });

  // Data retention
  router.get('/retention', async (req: Request, res: Response) => {
    const setting = await prisma.dataRetentionSetting.findUnique({ where: { userId: req.user!.userId } });
    res.json({ retentionDays: setting?.retentionDays ?? 365 });
  });

  router.put('/retention', async (req: Request, res: Response) => {
    const parsed = retentionSchema.safeParse(req.body);
    if (!parsed.success) throw new ApiError(400, 'Invalid retention data', parsed.error.flatten());

    const setting = await prisma.dataRetentionSetting.upsert({
      where: { userId: req.user!.userId },
      create: { userId: req.user!.userId, retentionDays: parsed.data.retentionDays },
      update: { retentionDays: parsed.data.retentionDays },
    });
    res.json({ setting });
  });

  // Push subscription
  router.post('/push-subscription', async (req: Request, res: Response) => {
    const { subscription } = req.body as { subscription: { endpoint: string; keys: Record<string, string> } };
    if (!subscription?.endpoint || !subscription?.keys) {
      throw new ApiError(400, 'Invalid push subscription');
    }

    await prisma.pushSubscription.upsert({
      where: { endpoint: subscription.endpoint },
      create: {
        userId: req.user!.userId,
        endpoint: subscription.endpoint,
        keysJson: JSON.stringify(subscription.keys),
      },
      update: { userId: req.user!.userId, keysJson: JSON.stringify(subscription.keys) },
    });

    // Also update the User.pushSubscriptionJson for quick access
    await prisma.user.update({
      where: { id: req.user!.userId },
      data: { pushSubscriptionJson: JSON.stringify(subscription) },
    });

    res.json({ ok: true });
  });

  router.delete('/push-subscription', async (req: Request, res: Response) => {
    await prisma.pushSubscription.deleteMany({ where: { userId: req.user!.userId } });
    await prisma.user.update({
      where: { id: req.user!.userId },
      data: { pushSubscriptionJson: null },
    });
    res.json({ ok: true });
  });

  // Delete old records based on retention
  router.post('/apply-retention', async (req: Request, res: Response) => {
    const setting = await prisma.dataRetentionSetting.findUnique({ where: { userId: req.user!.userId } });
    const days = setting?.retentionDays ?? 365;
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [deletedCtx, deletedMsgs] = await Promise.all([
      prisma.deviceContext.deleteMany({
        where: { userId: req.user!.userId, timestamp: { lt: cutoff } },
      }),
      prisma.messageRecipient.deleteMany({
        where: {
          OR: [{ recipientId: req.user!.userId }, { message: { senderId: req.user!.userId } }],
          queuedAt: { lt: cutoff },
        },
      }),
    ]);

    res.json({ deletedContexts: deletedCtx.count, deletedMessages: deletedMsgs.count });
  });

  // Delete account
  router.delete('/account', async (req: Request, res: Response) => {
    await prisma.user.delete({ where: { id: req.user!.userId } });
    res.json({ ok: true });
  });

  // VAPID public key
  router.get('/vapid-public-key', (_req: Request, res: Response) => {
    if (!config.vapid.configured) {
      res.json({ configured: false, publicKey: null });
    } else {
      res.json({ configured: true, publicKey: config.vapid.publicKey });
    }
  });

  return { router, emailTrackingRouter: buildEmailTracking(prisma) };
}

function buildEmailTracking(prisma: PrismaClient): Router {
  const router = Router();

  router.get('/open/:messageId/:recipientId', async (req: Request, res: Response) => {
    try {
      const mr = await prisma.messageRecipient.findFirst({
        where: { messageId: req.params.messageId, recipientId: req.params.recipientId },
      });
      if (mr && mr.status === 'SENT') {
        await prisma.messageRecipient.update({
          where: { id: mr.id },
          data: { status: 'DELIVERED', deliveredAt: new Date() },
        });
      }
    } catch {}
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    res.set('Content-Type', 'image/gif');
    res.send(gif);
  });

  return router;
}
