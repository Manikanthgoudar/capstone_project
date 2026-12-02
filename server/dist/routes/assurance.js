"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.acknowledgeSchema = exports.ACK_RESPONSES = void 0;
exports.assuranceRoutes = assuranceRoutes;
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const socket_1 = require("../socket");
const emailNotifications_1 = require("../services/emailNotifications");
const zod_1 = require("zod");
exports.ACK_RESPONSES = ['RECEIVED', 'UNDERSTOOD', 'WILL_DO', 'NEED_CLARIFICATION'];
exports.acknowledgeSchema = zod_1.z.object({
    response: zod_1.z.enum(['RECEIVED', 'UNDERSTOOD', 'WILL_DO', 'NEED_CLARIFICATION']),
    note: zod_1.z.string().max(500).optional(),
});
const REMINDER_COOLDOWN_MIN = 30; // never spam the recipient
const ackStatusFor = {
    RECEIVED: 'ACKNOWLEDGED',
    UNDERSTOOD: 'ACKNOWLEDGED',
    WILL_DO: 'ACTION_ACCEPTED',
    NEED_CLARIFICATION: 'CLARIFICATION_REQUESTED',
};
async function recordEvent(prisma, messageRecipientId, type, detail, isSystemReceipt = false) {
    await prisma.assuranceEvent.create({
        data: { messageRecipientId, type, detail, isSystemReceipt },
    }).catch(() => { });
}
async function loadMr(prisma, id) {
    const mr = await prisma.messageRecipient.findUnique({
        where: { id },
        include: {
            message: {
                select: {
                    id: true, subject: true, body: true, priority: true, createdAt: true, senderId: true,
                    requireAcknowledgement: true, requiredAcknowledgement: true, ackDeadlineMinutes: true,
                    sender: { select: { id: true, name: true, email: true } },
                },
            },
        },
    });
    if (!mr)
        throw new errorHandler_1.ApiError(404, 'Message not found');
    return mr;
}
function assuranceRoutes(prisma) {
    const router = (0, express_1.Router)();
    router.use(auth_1.requireAuth);
    // ── Recipient inbox with acknowledgement requirements ──
    router.get('/inbox', async (req, res) => {
        const items = await prisma.messageRecipient.findMany({
            where: { recipientId: req.user.userId },
            orderBy: { queuedAt: 'desc' },
            take: 50,
            include: {
                message: {
                    select: {
                        id: true, subject: true, body: true, priority: true, createdAt: true,
                        requireAcknowledgement: true, requiredAcknowledgement: true, ackDeadlineMinutes: true,
                        sender: { select: { id: true, name: true, email: true } },
                    },
                },
            },
        });
        const now = Date.now();
        res.json({
            items: items.map((it) => {
                const deadlineAt = it.message.ackDeadlineMinutes
                    ? new Date(new Date(it.queuedAt).getTime() + it.message.ackDeadlineMinutes * 60000)
                    : null;
                const awaiting = it.message.requireAcknowledgement && !it.acknowledgedAt;
                return {
                    ...it,
                    requiresAck: it.message.requireAcknowledgement,
                    requiredAcknowledgement: it.message.requiredAcknowledgement,
                    deadlineAt,
                    overdue: awaiting && deadlineAt ? deadlineAt.getTime() < now : false,
                    awaitingAck: awaiting,
                };
            }),
        });
    });
    // ── Explicit recipient acknowledgement (NOT a system delivery receipt) ──
    router.post('/:mrId/acknowledge', async (req, res) => {
        const parsed = exports.acknowledgeSchema.safeParse(req.body);
        if (!parsed.success) {
            throw new errorHandler_1.ApiError(400, 'Invalid acknowledgement data', parsed.error.flatten());
        }
        const { response, note } = parsed.data;
        const mr = await loadMr(prisma, req.params.mrId);
        if (mr.recipientId !== req.user.userId) {
            throw new errorHandler_1.ApiError(403, 'Only the recipient can acknowledge this message');
        }
        if (!mr.message.requireAcknowledgement) {
            throw new errorHandler_1.ApiError(400, 'This message does not require an acknowledgement');
        }
        if (mr.acknowledgedAt) {
            throw new errorHandler_1.ApiError(409, 'This message has already been acknowledged');
        }
        const now = new Date();
        const ackStatus = ackStatusFor[response];
        const ack = await prisma.messageAcknowledgement.create({
            data: {
                messageRecipientId: mr.id,
                recipientId: req.user.userId,
                response,
                note: note || null,
                respondedAt: now,
            },
        });
        // Also record the read (an explicit response implies the message was read)
        const readData = {};
        if (mr.status !== 'READ') {
            readData.status = 'READ';
            readData.readAt = now;
            await recordEvent(prisma, mr.id, 'READ', 'Message opened while acknowledging (system receipt).', true);
        }
        const updated = await prisma.messageRecipient.update({
            where: { id: mr.id },
            data: { ...readData, ackStatus, acknowledgedAt: now },
        });
        await recordEvent(prisma, mr.id, 'ACK_RESPONDED', `Recipient responded "${response.replace(/_/g, ' ')}"${note ? ` — note: ${note}` : ''} (explicit recipient response, not a system receipt).`, false);
        // Notify the sender in real time
        const io = (0, socket_1.getSocketServer)();
        if (io) {
            io.to(`user:${mr.message.senderId}`).emit('ack:update', {
                messageRecipientId: mr.id,
                messageId: mr.messageId,
                response,
                ackStatus,
                acknowledgedAt: now.toISOString(),
            });
        }
        // Email notification to the sender's real inbox (when SMTP is configured)
        await (0, emailNotifications_1.notifySenderOfAcknowledgement)(prisma, mr.id, response, note).catch(() => { });
        const required = mr.message.requiredAcknowledgement;
        res.json({
            acknowledgement: ack,
            ackStatus,
            matchesRequired: required ? required === response : null,
            note: required && required !== response
                ? `Sender requested "${required.replace(/_/g, ' ')}"; your response "${response.replace(/_/g, ' ')}" was recorded and the sender can follow up.`
                : 'Acknowledgement recorded. An acknowledgement does not prove the promised action was performed — it records the recipient\'s explicit response only.',
        });
    });
    // ── Sender-side pending acknowledgements + overdue detection ──
    router.get('/pending', async (req, res) => {
        const rows = await prisma.messageRecipient.findMany({
            where: {
                message: { senderId: req.user.userId, requireAcknowledgement: true },
                acknowledgedAt: null,
            },
            orderBy: { queuedAt: 'desc' },
            take: 100,
            include: {
                message: {
                    select: {
                        id: true, subject: true, priority: true, createdAt: true,
                        requiredAcknowledgement: true, ackDeadlineMinutes: true,
                        sender: { select: { id: true, name: true } },
                    },
                },
                recipient: { select: { id: true, name: true, email: true } },
            },
        });
        const now = Date.now();
        res.json({
            items: rows.map((it) => {
                const deadlineAt = it.message.ackDeadlineMinutes
                    ? new Date(new Date(it.queuedAt).getTime() + it.message.ackDeadlineMinutes * 60000)
                    : null;
                const overdue = deadlineAt ? deadlineAt.getTime() < now : false;
                return {
                    id: it.id,
                    message: it.message,
                    recipient: it.recipient,
                    status: it.status,
                    queuedAt: it.queuedAt,
                    sentAt: it.sentAt,
                    deliveredAt: it.deliveredAt,
                    readAt: it.readAt,
                    requiredAcknowledgement: it.message.requiredAcknowledgement,
                    deadlineAt,
                    overdue,
                    reminderAvailable: !it.ackReminderSentAt ||
                        now - new Date(it.ackReminderSentAt).getTime() > REMINDER_COOLDOWN_MIN * 60000,
                    lastReminderAt: it.ackReminderSentAt,
                };
            }),
        });
    });
    // ── Send a reminder (manual, cooldown-protected, never automatic) ──
    router.post('/:mrId/remind', async (req, res) => {
        const mr = await loadMr(prisma, req.params.mrId);
        if (mr.message.senderId !== req.user.userId) {
            throw new errorHandler_1.ApiError(403, 'Only the sender can request a reminder');
        }
        if (mr.acknowledgedAt)
            throw new errorHandler_1.ApiError(400, 'This message is already acknowledged');
        const now = Date.now();
        if (mr.ackReminderSentAt && now - new Date(mr.ackReminderSentAt).getTime() <= REMINDER_COOLDOWN_MIN * 60000) {
            const waitMin = Math.ceil((REMINDER_COOLDOWN_MIN * 60000 - (now - new Date(mr.ackReminderSentAt).getTime())) / 60000);
            throw new errorHandler_1.ApiError(429, `A reminder was sent recently. To avoid spamming the recipient, wait ${waitMin} more minute(s).`);
        }
        const updated = await prisma.messageRecipient.update({
            where: { id: mr.id },
            data: { ackReminderSentAt: new Date() },
        });
        await recordEvent(prisma, mr.id, 'ACK_REMINDER', 'Sender sent a single acknowledgement reminder (manual — recipients are never automatically spammed).', false);
        const io = (0, socket_1.getSocketServer)();
        if (io) {
            io.to(`user:${mr.recipientId}`).emit('ack:reminder', {
                messageRecipientId: mr.id,
                subject: mr.message.subject,
                from: req.user.name ?? 'The sender',
            });
        }
        res.json({ messageRecipient: updated, remindedAt: updated.ackReminderSentAt });
    });
    // ── Assurance timeline: every delivery + acknowledgement event ──
    router.get('/timeline/:mrId', async (req, res) => {
        const mr = await loadMr(prisma, req.params.mrId);
        if (mr.recipientId !== req.user.userId && mr.message.senderId !== req.user.userId) {
            throw new errorHandler_1.ApiError(403, 'Forbidden');
        }
        const [events, acks, attempts] = await Promise.all([
            prisma.assuranceEvent.findMany({ where: { messageRecipientId: mr.id }, orderBy: { createdAt: 'asc' } }),
            prisma.messageAcknowledgement.findMany({ where: { messageRecipientId: mr.id }, orderBy: { respondedAt: 'asc' } }),
            prisma.deliveryAttempt.findMany({ where: { messageRecipientId: mr.id }, orderBy: { attemptNumber: 'asc' } }),
        ]);
        const timeline = [];
        if (mr.queuedAt)
            timeline.push({ at: mr.queuedAt.toISOString(), label: 'Queued', detail: 'Message accepted by the engine.', kind: 'QUEUED', system: true });
        if (mr.sentAt)
            timeline.push({ at: mr.sentAt.toISOString(), label: 'Sent', detail: 'Delivery attempt dispatched.', kind: 'SENT', system: true });
        if (mr.deliveredAt)
            timeline.push({ at: mr.deliveredAt.toISOString(), label: 'Delivered (system receipt)', detail: 'System-generated delivery receipt — proves transport, not a recipient response.', kind: 'DELIVERED', system: true });
        if (mr.readAt)
            timeline.push({ at: mr.readAt.toISOString(), label: 'Read (system receipt)', detail: 'System-generated read receipt.', kind: 'READ', system: true });
        if (mr.message.requireAcknowledgement) {
            const deadlineAt = mr.message.ackDeadlineMinutes
                ? new Date(new Date(mr.queuedAt).getTime() + mr.message.ackDeadlineMinutes * 60000)
                : null;
            timeline.push({
                at: mr.queuedAt.toISOString(),
                label: 'Acknowledgement requested',
                detail: `Sender requires "${(mr.message.requiredAcknowledgement ?? 'RECEIVED').replace(/_/g, ' ')}"${deadlineAt ? ` by ${deadlineAt.toLocaleString()}` : ''}.`,
                kind: 'ACK_REQUESTED', system: false,
            });
        }
        for (const a of attempts) {
            timeline.push({
                at: a.attemptedAt.toISOString(),
                label: `Attempt #${a.attemptNumber} ${a.outcome === 'SUCCESS' ? 'succeeded' : 'failed'}`,
                detail: `Channel ${a.channel}${a.errorMessage ? ` — ${a.errorMessage}` : ''} (${a.durationMs} ms).`,
                kind: a.outcome === 'SUCCESS' ? 'ATTEMPT_OK' : 'ATTEMPT_FAIL', system: true,
            });
        }
        for (const e of events) {
            timeline.push({ at: e.createdAt.toISOString(), label: e.type.replace(/_/g, ' '), detail: e.detail ?? undefined, kind: e.type, system: e.isSystemReceipt });
        }
        for (const a of acks) {
            timeline.push({
                at: a.respondedAt.toISOString(),
                label: `Acknowledged: ${a.response.replace(/_/g, ' ')}`,
                detail: `Explicit recipient response${a.note ? ` — "${a.note}"` : ''}. This is the recipient's statement, not proof the promised action was performed.`,
                kind: 'ACK', system: false,
            });
        }
        if (mr.acknowledgedAt) {
            timeline.push({
                at: mr.acknowledgedAt.toISOString(),
                label: `Acknowledgement status: ${mr.ackStatus?.replace(/_/g, ' ')}`,
                kind: 'ACK_STATUS', system: false,
            });
        }
        timeline.sort((x, y) => x.at.localeCompare(y.at));
        res.json({
            messageRecipient: {
                id: mr.id,
                status: mr.status,
                ackStatus: mr.ackStatus,
                acknowledgedAt: mr.acknowledgedAt,
                requireAcknowledgement: mr.message.requireAcknowledgement,
                requiredAcknowledgement: mr.message.requiredAcknowledgement,
                ackDeadlineMinutes: mr.message.ackDeadlineMinutes,
            },
            timeline,
        });
    });
    // ── Demonstration mode: seed sample sender + recipient accounts ──
    router.post('/demo-seed', async (req, res) => {
        const me = req.user.userId;
        const password = 'DemoPass123!';
        const ensureUser = async (email, name) => {
            const existing = await prisma.user.findUnique({ where: { email } });
            if (existing)
                return existing;
            const hash = await bcryptjs_1.default.hash(password, 10);
            return prisma.user.create({ data: { email, name, passwordHash: hash } });
        };
        const demoSender = await ensureUser('demo.sender@camd.io', 'Demo Sender');
        const demoRecipient = await ensureUser('demo.recipient@camd.io', 'Demo Recipient');
        // Sample message TO me (I act as the recipient) — requires "WILL DO"
        const inboundExists = await prisma.message.findFirst({
            where: { senderId: demoSender.id, recipients: { some: { recipientId: me } } },
        });
        if (!inboundExists) {
            const msg = await prisma.message.create({
                data: {
                    senderId: demoSender.id,
                    subject: 'Deploy the staging build before 6 PM',
                    body: 'Please deploy the staging build to the test cluster before 6 PM today and confirm once the health checks pass.',
                    priority: 'NORMAL',
                    requireAcknowledgement: true,
                    requiredAcknowledgement: 'WILL_DO',
                    ackDeadlineMinutes: 240,
                    recipients: { create: { recipientId: me, status: 'DELIVERED', channel: 'IN_APP', decisionReason: 'Demo seed — delivered in-app', deliveredAt: new Date(), acknowledgedAt: undefined } },
                },
                include: { recipients: true },
            });
            const mr = msg.recipients[0];
            await recordEvent(prisma, mr.id, 'DELIVERED', 'Delivered in-app (system receipt).', true);
            await recordEvent(prisma, mr.id, 'ACK_REQUESTED', 'Sender requires "Will do" within 4 hours.', false);
        }
        // Sample message FROM me to the demo recipient — requires "UNDERSTOOD"
        const outboundExists = await prisma.message.findFirst({
            where: { senderId: me, recipients: { some: { recipientId: demoRecipient.id } }, requireAcknowledgement: true },
        });
        if (!outboundExists) {
            const msg = await prisma.message.create({
                data: {
                    senderId: me,
                    subject: 'Please review the Q3 architecture notes',
                    body: 'Review the Q3 architecture notes before our sync tomorrow and acknowledge once you have read and understood them.',
                    priority: 'NORMAL',
                    requireAcknowledgement: true,
                    requiredAcknowledgement: 'UNDERSTOOD',
                    ackDeadlineMinutes: 720,
                    recipients: { create: { recipientId: demoRecipient.id, status: 'DELIVERED', channel: 'IN_APP', decisionReason: 'Demo seed — delivered in-app', deliveredAt: new Date() } },
                },
                include: { recipients: true },
            });
            const mr = msg.recipients[0];
            await recordEvent(prisma, mr.id, 'DELIVERED', 'Delivered in-app (system receipt).', true);
            await recordEvent(prisma, mr.id, 'ACK_REQUESTED', 'You require "Understood" within 12 hours.', false);
        }
        res.json({
            demoAccounts: [
                { role: 'Recipient', name: 'Demo Recipient', email: 'demo.recipient@camd.io', password },
                { role: 'Sender', name: 'Demo Sender', email: 'demo.sender@camd.io', password },
            ],
            note: 'Sign in with the Demo Recipient account to respond to the sample message that was sent to you.',
        });
    });
    return router;
}
//# sourceMappingURL=assurance.js.map