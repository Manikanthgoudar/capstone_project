"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.settingsRoutes = settingsRoutes;
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const schemas_1 = require("../validators/schemas");
const contextClassifier_1 = require("../services/contextClassifier");
const emailService_1 = require("../services/emailService");
const config_1 = require("../config");
function settingsRoutes(prisma) {
    const router = (0, express_1.Router)();
    router.use(auth_1.requireAuth);
    // Channel capability info
    router.get('/channels', async (_req, res) => {
        res.json({
            channels: {
                inApp: { available: true, configured: true },
                push: { available: true, configured: config_1.config.vapid.configured },
                email: {
                    available: true,
                    configured: config_1.config.smtp.configured,
                    host: config_1.config.smtp.configured ? config_1.config.smtp.host : null,
                    user: config_1.config.smtp.configured ? config_1.config.smtp.user : null,
                },
                sms: { available: true, configured: config_1.config.twilio.configured },
            },
        });
    });
    // Verify SMTP and send a test email to the signed-in user
    router.post('/test-email', async (req, res) => {
        const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
        if (!user)
            throw new errorHandler_1.ApiError(404, 'User not found');
        // Step 1: verify credentials with SMTP EHLO/AUTH before sending
        const verify = await (0, emailService_1.verifySMTPConnection)();
        if (!verify.ok) {
            throw new errorHandler_1.ApiError(400, verify.error ?? 'SMTP verification failed');
        }
        // Step 2: send the actual test email
        try {
            await (0, emailService_1.sendEmail)({
                to: user.email,
                subject: '[CAMD] Test email — delivery is working',
                text: 'This is a test email from the CAMD Framework.\n\n' +
                    'If you received this, Gmail SMTP is correctly configured and real email delivery is active.',
                html: `<div style="font-family:Segoe UI,Arial,sans-serif;padding:20px;border:1px solid #e2e8f0;border-radius:12px;max-width:520px">
          <h2 style="color:#14b8a6;margin-top:0">CAMD — email delivery is working ✔</h2>
          <p>Gmail SMTP is configured correctly.</p>
          <p>Every message you send will now be emailed to the recipient's real Gmail address, and delivery / acknowledgement notifications will arrive in your inbox.</p>
          <p style="font-size:12px;color:#94a3b8">Sent at ${new Date().toISOString()}</p>
        </div>`,
            });
            res.json({ sent: true, to: user.email, testedAt: new Date().toISOString() });
        }
        catch (err) {
            throw new errorHandler_1.ApiError(502, `Test email failed: ${err instanceof Error ? err.message : String(err)}`);
        }
    });
    // Profile
    router.get('/profile', async (req, res) => {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userId },
            select: { id: true, email: true, name: true, timezone: true, role: true, createdAt: true },
        });
        if (!user)
            throw new errorHandler_1.ApiError(404, 'User not found');
        res.json({ user });
    });
    router.put('/profile', async (req, res) => {
        const parsed = schemas_1.profileSchema.safeParse(req.body);
        if (!parsed.success)
            throw new errorHandler_1.ApiError(400, 'Invalid data', parsed.error.flatten());
        const { name, timezone, currentPassword, newPassword } = parsed.data;
        const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
        if (!user)
            throw new errorHandler_1.ApiError(404, 'User not found');
        const updateData = {};
        if (name)
            updateData.name = name;
        if (timezone)
            updateData.timezone = timezone;
        if (newPassword) {
            if (!currentPassword)
                throw new errorHandler_1.ApiError(400, 'Current password is required');
            const ok = await bcryptjs_1.default.compare(currentPassword, user.passwordHash);
            if (!ok)
                throw new errorHandler_1.ApiError(401, 'Current password is incorrect');
            updateData.passwordHash = await bcryptjs_1.default.hash(newPassword, config_1.config.bcryptRounds);
        }
        const updated = await prisma.user.update({
            where: { id: req.user.userId },
            data: updateData,
            select: { id: true, email: true, name: true, timezone: true, role: true },
        });
        res.json({ user: updated });
    });
    // Thresholds
    router.get('/thresholds', async (req, res) => {
        const rows = await prisma.thresholdConfig.findMany({ where: { userId: req.user.userId } });
        const merged = { ...contextClassifier_1.DEFAULT_THRESHOLDS };
        for (const row of rows) {
            const key = row.key;
            const val = parseFloat(row.value);
            if (!isNaN(val))
                merged[key] = val;
        }
        res.json({ thresholds: merged });
    });
    router.put('/thresholds', async (req, res) => {
        const parsed = schemas_1.thresholdSchema.safeParse(req.body);
        if (!parsed.success)
            throw new errorHandler_1.ApiError(400, 'Invalid threshold data', parsed.error.flatten());
        const { key, value } = parsed.data;
        const row = await prisma.thresholdConfig.upsert({
            where: { userId_key: { userId: req.user.userId, key } },
            create: { userId: req.user.userId, key, value },
            update: { value },
        });
        res.json({ threshold: row });
    });
    router.put('/thresholds/bulk', async (req, res) => {
        const entries = req.body;
        if (!Array.isArray(entries))
            throw new errorHandler_1.ApiError(400, 'Expected array');
        for (const entry of entries) {
            const parsed = schemas_1.thresholdSchema.safeParse(entry);
            if (!parsed.success)
                continue;
            await prisma.thresholdConfig.upsert({
                where: { userId_key: { userId: req.user.userId, key: parsed.data.key } },
                create: { userId: req.user.userId, key: parsed.data.key, value: parsed.data.value },
                update: { value: parsed.data.value },
            });
        }
        res.json({ ok: true });
    });
    // Data retention
    router.get('/retention', async (req, res) => {
        const setting = await prisma.dataRetentionSetting.findUnique({ where: { userId: req.user.userId } });
        res.json({ retentionDays: setting?.retentionDays ?? 365 });
    });
    router.put('/retention', async (req, res) => {
        const parsed = schemas_1.retentionSchema.safeParse(req.body);
        if (!parsed.success)
            throw new errorHandler_1.ApiError(400, 'Invalid retention data', parsed.error.flatten());
        const setting = await prisma.dataRetentionSetting.upsert({
            where: { userId: req.user.userId },
            create: { userId: req.user.userId, retentionDays: parsed.data.retentionDays },
            update: { retentionDays: parsed.data.retentionDays },
        });
        res.json({ setting });
    });
    // Push subscription
    router.post('/push-subscription', async (req, res) => {
        const { subscription } = req.body;
        if (!subscription?.endpoint || !subscription?.keys) {
            throw new errorHandler_1.ApiError(400, 'Invalid push subscription');
        }
        await prisma.pushSubscription.upsert({
            where: { endpoint: subscription.endpoint },
            create: {
                userId: req.user.userId,
                endpoint: subscription.endpoint,
                keysJson: JSON.stringify(subscription.keys),
            },
            update: { userId: req.user.userId, keysJson: JSON.stringify(subscription.keys) },
        });
        // Also update the User.pushSubscriptionJson for quick access
        await prisma.user.update({
            where: { id: req.user.userId },
            data: { pushSubscriptionJson: JSON.stringify(subscription) },
        });
        res.json({ ok: true });
    });
    router.delete('/push-subscription', async (req, res) => {
        await prisma.pushSubscription.deleteMany({ where: { userId: req.user.userId } });
        await prisma.user.update({
            where: { id: req.user.userId },
            data: { pushSubscriptionJson: null },
        });
        res.json({ ok: true });
    });
    // Delete old records based on retention
    router.post('/apply-retention', async (req, res) => {
        const setting = await prisma.dataRetentionSetting.findUnique({ where: { userId: req.user.userId } });
        const days = setting?.retentionDays ?? 365;
        const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        const [deletedCtx, deletedMsgs] = await Promise.all([
            prisma.deviceContext.deleteMany({
                where: { userId: req.user.userId, timestamp: { lt: cutoff } },
            }),
            prisma.messageRecipient.deleteMany({
                where: {
                    OR: [{ recipientId: req.user.userId }, { message: { senderId: req.user.userId } }],
                    queuedAt: { lt: cutoff },
                },
            }),
        ]);
        res.json({ deletedContexts: deletedCtx.count, deletedMessages: deletedMsgs.count });
    });
    // Delete account
    router.delete('/account', async (req, res) => {
        await prisma.user.delete({ where: { id: req.user.userId } });
        res.json({ ok: true });
    });
    // VAPID public key
    router.get('/vapid-public-key', (_req, res) => {
        if (!config_1.config.vapid.configured) {
            res.json({ configured: false, publicKey: null });
        }
        else {
            res.json({ configured: true, publicKey: config_1.config.vapid.publicKey });
        }
    });
    return { router, emailTrackingRouter: buildEmailTracking(prisma) };
}
function buildEmailTracking(prisma) {
    const router = (0, express_1.Router)();
    router.get('/open/:messageId/:recipientId', async (req, res) => {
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
        }
        catch { }
        const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
        res.set('Content-Type', 'image/gif');
        res.send(gif);
    });
    return router;
}
//# sourceMappingURL=settings.js.map