"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.policyRoutes = policyRoutes;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const schemas_1 = require("../validators/schemas");
const decisionEngine_1 = require("../services/decisionEngine");
const contextClassifier_1 = require("../services/contextClassifier");
function policyRoutes(prisma) {
    const router = (0, express_1.Router)();
    router.use(auth_1.requireAuth);
    router.get('/', async (req, res) => {
        const policies = await prisma.deliveryPolicy.findMany({
            where: { ownerId: req.user.userId },
            orderBy: [{ sortOrder: 'desc' }, { createdAt: 'asc' }],
        });
        res.json({ policies });
    });
    router.post('/', async (req, res) => {
        const parsed = schemas_1.policySchema.safeParse(req.body);
        if (!parsed.success) {
            throw new errorHandler_1.ApiError(400, 'Invalid policy data', parsed.error.flatten());
        }
        // Validate condition/action JSON structure
        try {
            const c = JSON.parse(parsed.data.conditionJson);
            const a = JSON.parse(parsed.data.actionJson);
            if (typeof c !== 'object' || typeof a !== 'object')
                throw new Error();
        }
        catch {
            throw new errorHandler_1.ApiError(400, 'conditionJson and actionJson must be valid JSON objects');
        }
        const policy = await prisma.deliveryPolicy.create({
            data: { ...parsed.data, ownerId: req.user.userId },
        });
        res.status(201).json({ policy });
    });
    router.put('/:id', async (req, res) => {
        const existing = await prisma.deliveryPolicy.findUnique({ where: { id: req.params.id } });
        if (!existing || existing.ownerId !== req.user.userId) {
            throw new errorHandler_1.ApiError(404, 'Policy not found');
        }
        const parsed = schemas_1.policySchema.partial().safeParse(req.body);
        if (!parsed.success) {
            throw new errorHandler_1.ApiError(400, 'Invalid policy data', parsed.error.flatten());
        }
        try {
            if (parsed.data.conditionJson)
                JSON.parse(parsed.data.conditionJson);
            if (parsed.data.actionJson)
                JSON.parse(parsed.data.actionJson);
        }
        catch {
            throw new errorHandler_1.ApiError(400, 'conditionJson and actionJson must be valid JSON objects');
        }
        const policy = await prisma.deliveryPolicy.update({
            where: { id: req.params.id },
            data: parsed.data,
        });
        res.json({ policy });
    });
    router.delete('/:id', async (req, res) => {
        const existing = await prisma.deliveryPolicy.findUnique({ where: { id: req.params.id } });
        if (!existing || existing.ownerId !== req.user.userId) {
            throw new errorHandler_1.ApiError(404, 'Policy not found');
        }
        await prisma.deliveryPolicy.delete({ where: { id: req.params.id } });
        res.status(204).send();
    });
    // Test a rule against the current live context of the requesting user
    router.post('/test', async (req, res) => {
        const { conditionJson, actionJson } = req.body;
        if (!conditionJson || !actionJson) {
            throw new errorHandler_1.ApiError(400, 'conditionJson and actionJson are required');
        }
        let condition;
        let action;
        try {
            condition = JSON.parse(conditionJson);
            action = JSON.parse(actionJson);
        }
        catch {
            throw new errorHandler_1.ApiError(400, 'Invalid JSON');
        }
        const latestCtx = await prisma.deviceContext.findFirst({
            where: { userId: req.user.userId },
            orderBy: { timestamp: 'desc' },
        });
        if (!latestCtx) {
            return res.json({
                hasContext: false,
                message: 'No live context data yet. Open the Live Context page to start sensing.',
            });
        }
        const thresholds = await (0, contextClassifier_1.loadThresholds)(prisma, req.user.userId);
        const classified = {
            networkState: latestCtx.networkState,
            batteryState: latestCtx.batteryState,
            activityState: latestCtx.activityState,
            timeWindow: latestCtx.timeWindow,
            isOnline: latestCtx.isOnline,
            localHour: latestCtx.localHour,
            timezone: latestCtx.timezone,
        };
        const priority = 'NORMAL';
        const fakePolicy = {
            id: 'test',
            ownerId: req.user.userId,
            name: 'Test policy',
            description: 'Rule evaluation preview',
            conditionJson: JSON.stringify(condition),
            actionJson: JSON.stringify(action),
            sortOrder: 999,
            enabled: true,
            createdAt: new Date(),
            updatedAt: new Date(),
        };
        const decision = (0, decisionEngine_1.evaluateDecision)(classified, priority, thresholds, [fakePolicy]);
        const matched = decision.reason.includes('Test policy');
        res.json({
            hasContext: true,
            context: classified,
            matched,
            decision,
        });
    });
    return router;
}
//# sourceMappingURL=policies.js.map