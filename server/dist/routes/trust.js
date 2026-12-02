"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.trustRoutes = trustRoutes;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const trustEngine_1 = require("../services/trustEngine");
const contextClassifier_1 = require("../services/contextClassifier");
const decisionEngine_1 = require("../services/decisionEngine");
async function assertCanView(prisma, viewerId, targetId, isAdmin) {
    if (viewerId === targetId || isAdmin)
        return;
    const sent = await prisma.message.count({
        where: { senderId: viewerId, recipients: { some: { recipientId: targetId } } },
    });
    if (!sent)
        throw new errorHandler_1.ApiError(403, 'You have not messaged this recipient, so their context is not visible to you');
}
async function loadReliability(prisma, userId) {
    const rows = await prisma.contextSourceConfig.findMany({ where: { userId } });
    const out = {};
    for (const r of rows) {
        const v = Math.max(0, Math.min(1, r.reliabilityScore));
        out[r.paramKey] = v;
    }
    return out;
}
function toRawContext(c) {
    return {
        connectionType: c.connectionType, effectiveType: c.effectiveType, downlink: c.downlink,
        rtt: c.rtt, saveData: null, batteryLevel: c.batteryLevel, batteryCharging: c.batteryCharging,
        latitude: c.latitude, longitude: c.longitude, speed: c.speed, accuracy: c.accuracy,
        pageVisibility: c.pageVisibility, deviceType: null,
        isOnline: c.isOnline, localHour: c.localHour, timezone: c.timezone,
    };
}
function trustRoutes(prisma) {
    const router = (0, express_1.Router)();
    router.use(auth_1.requireAuth);
    // ── Context inputs for the current (or a messaged) recipient ──
    router.get('/params', async (req, res) => {
        const targetId = req.query.recipientId || req.user.userId;
        await assertCanView(prisma, req.user.userId, targetId, req.user.role === 'admin');
        const rows = await prisma.deviceContext.findMany({
            where: { userId: targetId },
            orderBy: { timestamp: 'desc' },
            take: 60,
        });
        const history = rows.reverse();
        if (!history.length) {
            return res.json({
                hasContext: false,
                recipientId: targetId,
                params: trustEngine_1.PARAM_KEYS.map((k) => ({
                    key: k,
                    reportedValue: '—',
                    lastUpdated: null,
                    sourceReliability: trustEngine_1.DEFAULT_SOURCE_RELIABILITY[k],
                    halfLifeMinutes: trustEngine_1.PARAM_HALF_LIFE_MIN[k],
                    validity: 'MISSING',
                })),
            });
        }
        const rel = await loadReliability(prisma, targetId);
        const thresholds = await (0, contextClassifier_1.loadThresholds)(prisma, targetId);
        const bundle = (0, trustEngine_1.buildBundleFromHistory)(history);
        const trust = (0, trustEngine_1.evaluateTrust)(bundle, thresholds, trustEngine_1.DEFAULT_TRUST_THRESHOLDS, rel);
        res.json({
            hasContext: true,
            recipientId: targetId,
            params: trust.params.map((p) => ({
                key: p.key,
                reportedValue: p.reportedValue,
                lastUpdated: p.lastUpdated,
                ageMinutes: p.ageMinutes,
                sourceReliability: p.sourceReliability,
                freshness: p.freshness,
                consistency: p.consistency,
                quality: p.quality,
                validity: p.validity,
                issues: p.issues,
            })),
            trust: {
                overall: trust.overall,
                freshness: trust.freshness,
                reliability: trust.reliability,
                consistency: trust.consistency,
                decision: trust.decision,
                rationale: trust.rationale,
            },
        });
    });
    // ── Full evaluation: trust + recommended decision + raw vs validated comparison ──
    router.get('/evaluate', async (req, res) => {
        const targetId = req.query.recipientId || req.user.userId;
        const priority = (req.query.priority || 'NORMAL');
        await assertCanView(prisma, req.user.userId, targetId, req.user.role === 'admin');
        const historyRows = await prisma.deviceContext.findMany({
            where: { userId: targetId },
            orderBy: { timestamp: 'desc' },
            take: 60,
        });
        const history = historyRows.reverse();
        const thresholds = await (0, contextClassifier_1.loadThresholds)(prisma, targetId);
        const rel = await loadReliability(prisma, targetId);
        const policies = (await prisma.deliveryPolicy.findMany({
            where: { enabled: true, ownerId: targetId },
            orderBy: { sortOrder: 'desc' },
        }));
        if (!history.length) {
            const trust = (0, trustEngine_1.evaluateTrust)({
                network: { available: false, lastUpdated: new Date(), reportedValue: '—' },
                battery: { available: false, lastUpdated: new Date(), reportedValue: '—' },
                location: { available: false, lastUpdated: new Date(), reportedValue: '—' },
                activity: { available: false, lastUpdated: new Date(), reportedValue: '—' },
            }, thresholds, trustEngine_1.DEFAULT_TRUST_THRESHOLDS, rel);
            return res.json({
                hasContext: false,
                trust,
                recommendation: (0, trustEngine_1.recommendDelivery)(trust, priority),
                comparison: null,
                note: 'No device context recorded yet. The Trust Gate is demonstrating its empty-state fallback (conservative delivery, context re-requested).',
            });
        }
        const bundle = (0, trustEngine_1.buildBundleFromHistory)(history);
        const trust = (0, trustEngine_1.evaluateTrust)(bundle, thresholds, trustEngine_1.DEFAULT_TRUST_THRESHOLDS, rel);
        const recommendation = (0, trustEngine_1.recommendDelivery)(trust, priority);
        // Raw decision: what the existing engine would do with the unvalidated context.
        const latest = history[history.length - 1];
        const rawC = toRawContext(latest);
        const rawClassified = (0, contextClassifier_1.classifyContext)(rawC, thresholds);
        const rawDecision = (0, decisionEngine_1.evaluateDecision)({ ...rawClassified, isOnline: latest.isOnline, localHour: latest.localHour, timezone: latest.timezone }, priority, thresholds, policies);
        // Validated decision: sanitised context + conservative guard.
        const sanitized = (0, trustEngine_1.sanitizeContextForDecision)(trust);
        const validatedClassified = (0, contextClassifier_1.classifyContext)({ ...rawC, effectiveType: sanitized.networkState === 'STRONG' ? '4g' : sanitized.networkState === 'MODERATE' ? '3g' : null,
            rtt: null, downlink: null,
            batteryLevel: sanitized.batteryState === 'HEALTHY' ? 0.9 : sanitized.batteryState === 'LOW' ? 0.15 : 0.03,
            batteryCharging: false }, thresholds);
        let validatedDecision = (0, decisionEngine_1.evaluateDecision)({ ...validatedClassified, isOnline: latest.isOnline, localHour: latest.localHour, timezone: latest.timezone }, priority, thresholds, policies);
        // Conservative guard: never defer critical/urgent messages on uncertain context,
        // and never make an aggressive (timing) decision based on untrusted context.
        if (trust.decision !== 'USE_CONTEXT') {
            const timingRisky = validatedDecision.timing !== 'IMMEDIATE' && priority === 'URGENT';
            if (timingRisky) {
                validatedDecision = { ...validatedDecision, timing: 'IMMEDIATE', reason: 'SAFE FALLBACK: ' + validatedDecision.reason, deferUntil: undefined };
            }
            if (validatedDecision.format === 'FULL' && trust.overall < trust.thresholdsUsed.formatAdaptation) {
                validatedDecision = { ...validatedDecision, format: 'COMPACT' };
            }
            validatedDecision.reason = `[Trust Gate ${trust.overall.toFixed(2)} — ${trust.decision}] ` + validatedDecision.reason;
        }
        const rawTimingDeferred = rawDecision.timing !== 'IMMEDIATE';
        const incorrectDecision = rawTimingDeferred && trust.decision !== 'USE_CONTEXT'
            ? `Raw context would ${rawDecision.timing.replace('DEFER_', 'defer on ').toLowerCase() || 'defer'} based on parameters the Trust Gate rejected (${trust.params.filter((p) => p.validity !== 'VERIFIED').map((p) => p.key).join(', ') || 'none'}) — an incorrect decision.`
            : null;
        const comparison = {
            raw: {
                channel: rawDecision.channel, timing: rawDecision.timing, format: rawDecision.format,
                reason: rawDecision.reason,
            },
            validated: {
                channel: validatedDecision.channel, timing: validatedDecision.timing, format: validatedDecision.format,
                reason: validatedDecision.reason,
            },
            incorrectDecision,
            saferAlternative: trust.decision === 'USE_CONTEXT'
                ? 'Context is trusted — raw and validated decisions agree; no safer alternative needed.'
                : `Safer alternative selected: ${validatedDecision.timing === 'IMMEDIATE' ? 'immediate conservative delivery' : 'conservative delivery with reduced format'} via ${validatedDecision.channel}, using only VERIFIED context parameters.`,
            rawUsesUntrusted: trust.decision !== 'USE_CONTEXT',
        };
        // Persist the validation outcome.
        await prisma.contextTrustValidation.create({
            data: {
                userId: req.user.userId,
                subject: `recipient:${targetId}:priority:${priority}`,
                overallTrustScore: trust.overall,
                freshness: trust.freshness,
                reliability: trust.reliability,
                consistency: trust.consistency,
                decision: trust.decision,
                detailsJson: JSON.stringify({
                    params: trust.params.map((p) => ({ key: p.key, validity: p.validity, quality: p.quality, issues: p.issues })),
                    rationale: trust.rationale,
                    recommendation: { action: recommendation.action, adaptiveAllowed: recommendation.adaptiveAllowed },
                }),
                simulated: false,
            },
        }).catch(() => { });
        res.json({ hasContext: true, trust, recommendation, comparison });
    });
    // ── Demonstration scenarios A–D (simulated, clearly marked) ──
    router.get('/scenarios', async (_req, res) => {
        const scenarios = (0, trustEngine_1.runScenarios)();
        res.json({
            simulated: true,
            note: 'All scenario context data is simulated for demonstration. It is clearly marked as simulated wherever it is displayed.',
            weights: trustEngine_1.TRUST_WEIGHTS,
            scenarios: scenarios.map((s) => ({
                key: s.key,
                title: s.title,
                description: s.description,
                simulated: s.simulated,
                trust: {
                    overall: s.trust.overall,
                    freshness: s.trust.freshness,
                    reliability: s.trust.reliability,
                    consistency: s.trust.consistency,
                    decision: s.trust.decision,
                },
                params: s.trust.params,
                unreliableParams: s.unreliableParams,
                explanation: s.explanation,
                rationale: s.trust.rationale,
            })),
        });
    });
    // ── Persisted validation history ──
    router.get('/history', async (req, res) => {
        const rows = await prisma.contextTrustValidation.findMany({
            where: { userId: req.user.userId, simulated: false },
            orderBy: { createdAt: 'desc' },
            take: 25,
        });
        res.json({
            history: rows.map((r) => ({
                id: r.id,
                subject: r.subject,
                overall: r.overallTrustScore,
                freshness: r.freshness,
                reliability: r.reliability,
                consistency: r.consistency,
                decision: r.decision,
                createdAt: r.createdAt,
            })),
        });
    });
    // ── Source reliability configuration ──
    router.get('/sources', async (req, res) => {
        const rows = await prisma.contextSourceConfig.findMany({ where: { userId: req.user.userId } });
        const map = {};
        for (const k of trustEngine_1.PARAM_KEYS)
            map[k] = trustEngine_1.DEFAULT_SOURCE_RELIABILITY[k];
        for (const r of rows)
            map[r.paramKey] = r.reliabilityScore;
        res.json({ sources: map, defaults: trustEngine_1.DEFAULT_SOURCE_RELIABILITY });
    });
    router.put('/sources', async (req, res) => {
        const { sources } = req.body;
        if (!sources || typeof sources !== 'object')
            throw new errorHandler_1.ApiError(400, 'Body must contain a sources object');
        for (const [key, value] of Object.entries(sources)) {
            if (!trustEngine_1.PARAM_KEYS.includes(key))
                throw new errorHandler_1.ApiError(400, `Unknown parameter: ${key}`);
            const v = Math.max(0, Math.min(1, Number(value)));
            if (isNaN(v))
                throw new errorHandler_1.ApiError(400, `Invalid reliability value for ${key}`);
            await prisma.contextSourceConfig.upsert({
                where: { userId_paramKey: { userId: req.user.userId, paramKey: key } },
                create: { userId: req.user.userId, paramKey: key, reliabilityScore: v },
                update: { reliabilityScore: v },
            });
        }
        res.json({ ok: true });
    });
    return router;
}
//# sourceMappingURL=trust.js.map