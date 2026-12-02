"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.messageRoutes = messageRoutes;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const schemas_1 = require("../validators/schemas");
const decisionEngine_1 = require("../services/decisionEngine");
const contextClassifier_1 = require("../services/contextClassifier");
const queueService_1 = require("../services/queueService");
const trustEngine_1 = require("../services/trustEngine");
const emailNotifications_1 = require("../services/emailNotifications");
function messageRoutes(prisma) {
    const router = (0, express_1.Router)();
    router.use(auth_1.requireAuth);
    // List users (for recipient selection)
    router.get('/users', async (req, res) => {
        const users = await prisma.user.findMany({
            select: { id: true, name: true, email: true },
            orderBy: { name: 'asc' },
        });
        res.json({ users });
    });
    router.post('/', async (req, res) => {
        const parsed = schemas_1.sendMessageSchema.safeParse(req.body);
        if (!parsed.success) {
            throw new errorHandler_1.ApiError(400, 'Invalid message data', parsed.error.flatten());
        }
        const { subject, body, recipientIds, guestEmails, priority, mediaUrl, requireAcknowledgement = false, requiredAcknowledgement, ackDeadlineMinutes } = parsed.data;
        // Validate registered recipient IDs
        const registeredRecipients = recipientIds.length
            ? await prisma.user.findMany({
                where: { id: { in: recipientIds } },
                select: { id: true, name: true },
            })
            : [];
        if (registeredRecipients.length !== recipientIds.length) {
            throw new errorHandler_1.ApiError(400, 'One or more recipients not found');
        }
        // Resolve guest emails → upsert a lightweight user record so delivery works
        const guestIds = [];
        // Track which recipient IDs are external (not pre-registered) so we can
        // force the EMAIL channel for them.
        const externalRecipientIds = new Set();
        for (const email of guestEmails) {
            const existing = await prisma.user.findUnique({ where: { email } });
            if (existing) {
                // Already registered — just add their id (avoid duplicates)
                if (!recipientIds.includes(existing.id))
                    guestIds.push(existing.id);
                // Also treat as external if they have an empty passwordHash (placeholder)
                if (!existing.passwordHash)
                    externalRecipientIds.add(existing.id);
            }
            else {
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
                externalRecipientIds.add(guest.id);
            }
        }
        const allRecipientIds = [...new Set([...recipientIds, ...guestIds])];
        const message = await prisma.message.create({
            data: {
                senderId: req.user.userId,
                subject,
                body,
                mediaUrl,
                priority,
                requireAcknowledgement,
                requiredAcknowledgement: requireAcknowledgement ? requiredAcknowledgement : null,
                ackDeadlineMinutes: requireAcknowledgement ? ackDeadlineMinutes ?? null : null,
                recipients: {
                    create: allRecipientIds.map((rid) => ({
                        recipientId: rid,
                        status: 'QUEUED',
                        decisionReason: 'Awaiting decision engine',
                        ...(requireAcknowledgement ? { ackStatus: 'AWAITING' } : {}),
                    })),
                },
            },
            include: { recipients: true },
        });
        const results = [];
        for (const mr of message.recipients) {
            // Load recipient's context history (for the Context Trust Gate)
            const historyRows = await prisma.deviceContext.findMany({
                where: { userId: mr.recipientId },
                orderBy: { timestamp: 'desc' },
                take: 60,
            });
            const history = historyRows.reverse();
            const latestCtx = history.length ? history[history.length - 1] : null;
            const thresholds = await (0, contextClassifier_1.loadThresholds)(prisma, mr.recipientId);
            // ── CAMD Context Trust Gate: validate context quality before use ──
            let trustNote = '';
            let sanitizedOverrides = null;
            if (latestCtx && history.length) {
                const bundle = (0, trustEngine_1.buildBundleFromHistory)(history);
                const relRows = await prisma.contextSourceConfig.findMany({ where: { userId: mr.recipientId } });
                const rel = {};
                for (const r of relRows)
                    rel[r.paramKey] = r.reliabilityScore;
                const trust = (0, trustEngine_1.evaluateTrust)(bundle, thresholds, undefined, rel);
                const rec = (0, trustEngine_1.recommendDelivery)(trust, priority);
                if (trust.decision !== 'USE_CONTEXT') {
                    sanitizedOverrides = (0, trustEngine_1.sanitizeContextForDecision)(trust);
                    trustNote =
                        `[Trust Gate ${trust.overall.toFixed(2)} — ${trust.decision}] Context ${trust.decision === 'IGNORE_CONTEXT' ? 'ignored' : 'only partially trusted'}; conservative delivery applied. `;
                }
                // Persist the validation outcome
                await prisma.contextTrustValidation.create({
                    data: {
                        userId: req.user.userId,
                        subject: `send:${message.id}:${mr.recipientId}`,
                        overallTrustScore: trust.overall,
                        freshness: trust.freshness,
                        reliability: trust.reliability,
                        consistency: trust.consistency,
                        decision: trust.decision,
                        detailsJson: JSON.stringify({
                            recommendation: { action: rec.action, adaptiveAllowed: rec.adaptiveAllowed },
                            params: trust.params.map((p) => ({ key: p.key, validity: p.validity })),
                        }),
                        simulated: false,
                    },
                }).catch(() => { });
            }
            const classified = latestCtx
                ? {
                    networkState: sanitizedOverrides ? sanitizedOverrides.networkState : latestCtx.networkState,
                    batteryState: sanitizedOverrides ? sanitizedOverrides.batteryState : latestCtx.batteryState,
                    activityState: sanitizedOverrides ? sanitizedOverrides.activityState : latestCtx.activityState,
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
            let decision;
            const isExternal = externalRecipientIds.has(mr.recipientId);
            if (classified) {
                decision = (0, decisionEngine_1.evaluateDecision)(classified, priority, thresholds, policies);
            }
            else {
                decision = (0, decisionEngine_1.evaluateDecision)({
                    networkState: 'MODERATE',
                    batteryState: 'HEALTHY',
                    activityState: 'ACTIVE',
                    timeWindow: 'WORKING_HOURS',
                    isOnline: true,
                    localHour: new Date().getHours(),
                    timezone: 'UTC',
                }, priority, thresholds, policies);
                decision.reason = 'No context data yet — ' + decision.reason.toLowerCase();
            }
            // External (non-registered) recipients cannot receive in-app or push messages.
            // Force EMAIL channel. If SMTP is not configured, the queue worker will
            // record a FAILURE with a clear error message — never silently pretend to deliver.
            if (isExternal && decision.channel !== 'EMAIL' && decision.channel !== 'SMS') {
                decision = {
                    ...decision,
                    channel: 'EMAIL',
                    reason: decision.reason + ' | External recipient — forced to EMAIL channel.',
                };
            }
            const timing = decision.timing;
            if (trustNote)
                decision.reason = trustNote + decision.reason;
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
                await (0, queueService_1.enqueueDelivery)(mr.id);
            }
            else if (decision.deferUntil) {
                const delay = decision.deferUntil.getTime() - Date.now();
                await (0, queueService_1.enqueueDelivery)(mr.id, Math.max(delay, 0));
            }
            else {
                // Deferred without explicit time, retry in 5 min
                await (0, queueService_1.enqueueDelivery)(mr.id, 5 * 60 * 1000);
            }
            // ── Real-inbox email delivery ──
            // Always send a copy to the recipient's real email address (e.g. their
            // Gmail) and notify the sender at their own inbox. Runs only when SMTP
            // is configured; failures never break the send.
            await (0, emailNotifications_1.emailRecipientCopy)(prisma, mr.id).catch(() => { });
            await (0, emailNotifications_1.notifySenderOfSend)(prisma, mr.id).catch(() => { });
            // Assurance events for acknowledgement requests
            if (requireAcknowledgement) {
                await prisma.assuranceEvent.create({
                    data: {
                        messageRecipientId: mr.id,
                        type: 'ACK_REQUESTED',
                        detail: `Sender requires "${(requiredAcknowledgement ?? 'RECEIVED').replace(/_/g, ' ')}" from the recipient.`,
                    },
                }).catch(() => { });
                if (ackDeadlineMinutes) {
                    await prisma.assuranceEvent.create({
                        data: {
                            messageRecipientId: mr.id,
                            type: 'ACK_DEADLINE_SET',
                            detail: `Acknowledgement deadline: ${ackDeadlineMinutes} minutes.`,
                        },
                    }).catch(() => { });
                }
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
    router.get('/inbox', async (req, res) => {
        const items = await prisma.messageRecipient.findMany({
            where: { recipientId: req.user.userId },
            orderBy: { queuedAt: 'desc' },
            take: 50,
            include: {
                message: { select: { id: true, subject: true, body: true, priority: true, sender: { select: { name: true } } } },
            },
        });
        res.json({ items });
    });
    // Mark read
    router.post('/:messageRecipientId/read', async (req, res) => {
        const mr = await prisma.messageRecipient.findUnique({
            where: { id: req.params.messageRecipientId },
        });
        if (!mr || mr.recipientId !== req.user.userId) {
            throw new errorHandler_1.ApiError(404, 'Message not found');
        }
        const updated = await prisma.messageRecipient.update({
            where: { id: mr.id },
            data: { status: 'READ', readAt: new Date() },
        });
        await prisma.assuranceEvent.create({
            data: {
                messageRecipientId: mr.id,
                type: 'READ',
                detail: 'Read (system receipt — read receipt, not a recipient response).',
                isSystemReceipt: true,
            },
        }).catch(() => { });
        res.json({ messageRecipient: updated });
    });
    return router;
}
//# sourceMappingURL=messages.js.map