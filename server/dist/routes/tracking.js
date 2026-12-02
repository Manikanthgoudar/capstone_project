"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.trackingRoutes = trackingRoutes;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const schemas_1 = require("../validators/schemas");
function trackingRoutes(prisma) {
    const router = (0, express_1.Router)();
    router.use(auth_1.requireAuth);
    router.get('/', async (req, res) => {
        const parsed = schemas_1.paginationSchema.safeParse(req.query);
        if (!parsed.success) {
            throw new errorHandler_1.ApiError(400, 'Invalid query parameters', parsed.error.flatten());
        }
        const { page, pageSize, status, channel, priority, search, from, to } = parsed.data;
        const userId = req.user.userId;
        const where = {
            OR: [{ recipientId: userId }, { message: { senderId: userId } }],
        };
        if (status)
            where.status = status;
        if (channel)
            where.channel = channel;
        if (priority)
            where.message = { ...where.message, priority };
        if (from || to) {
            const queuedAt = {};
            if (from)
                queuedAt.gte = new Date(from);
            if (to)
                queuedAt.lte = new Date(`${to}T23:59:59`);
            where.queuedAt = queuedAt;
        }
        if (search) {
            where.message = {
                ...where.message,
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
    router.get('/export', async (req, res) => {
        const userId = req.user.userId;
        const where = {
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
        const csvEscape = (val) => {
            if (val == null)
                return '';
            const s = String(val).replace(/"/g, '""');
            return `"${s}"`;
        };
        const rows = items.map((it) => [
            it.messageId, it.message.subject, it.message.sender.name, it.recipient.name,
            it.message.priority, it.channel, it.format, it.status, it.decisionReason,
            it.retryCount, it.queuedAt?.toISOString(), it.sentAt?.toISOString(),
            it.deliveredAt?.toISOString(), it.readAt?.toISOString(), it.failedAt?.toISOString(),
            it.lastError,
        ].map(csvEscape).join(','));
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="delivery-log.csv"');
        res.send([header, ...rows].join('\n'));
    });
    // Detail for a single messageRecipient (status timeline)
    router.get('/:id', async (req, res) => {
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
        if (!mr)
            throw new errorHandler_1.ApiError(404, 'Message not found');
        // Only sender or recipient can view
        if (mr.recipientId !== req.user.userId && mr.message.sender.id !== req.user.userId) {
            throw new errorHandler_1.ApiError(403, 'Forbidden');
        }
        res.json({ messageRecipient: mr });
    });
    return router;
}
//# sourceMappingURL=tracking.js.map