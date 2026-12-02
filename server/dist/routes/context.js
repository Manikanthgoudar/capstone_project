"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.contextRoutes = contextRoutes;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
function contextRoutes(prisma) {
    const router = (0, express_1.Router)();
    router.use(auth_1.requireAuth);
    // Get latest context for the current user
    router.get('/latest', async (req, res) => {
        const ctx = await prisma.deviceContext.findFirst({
            where: { userId: req.user.userId },
            orderBy: { timestamp: 'desc' },
        });
        res.json({ context: ctx ?? null });
    });
    // Get context history (last N entries)
    router.get('/history', async (req, res) => {
        const limit = Math.min(parseInt(req.query.limit ?? '50'), 200);
        const rows = await prisma.deviceContext.findMany({
            where: { userId: req.user.userId },
            orderBy: { timestamp: 'desc' },
            take: limit,
        });
        res.json({ history: rows.reverse() });
    });
    // Get context for a specific user (admin or self)
    router.get('/user/:userId', async (req, res) => {
        const { userId } = req.params;
        if (userId !== req.user.userId && req.user.role !== 'admin') {
            throw new errorHandler_1.ApiError(403, 'Forbidden');
        }
        const ctx = await prisma.deviceContext.findFirst({
            where: { userId },
            orderBy: { timestamp: 'desc' },
        });
        res.json({ context: ctx ?? null });
    });
    return router;
}
//# sourceMappingURL=context.js.map