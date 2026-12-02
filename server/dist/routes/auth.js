"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRoutes = authRoutes;
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const schemas_1 = require("../validators/schemas");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const rateLimiter_1 = require("../middleware/rateLimiter");
const config_1 = require("../config");
function authRoutes(prisma) {
    const router = (0, express_1.Router)();
    router.post('/signup', rateLimiter_1.authLimiter, async (req, res) => {
        const parsed = schemas_1.signUpSchema.safeParse(req.body);
        if (!parsed.success) {
            throw new errorHandler_1.ApiError(400, 'Invalid sign-up data', parsed.error.flatten());
        }
        const { name, email, password, timezone } = parsed.data;
        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing) {
            throw new errorHandler_1.ApiError(409, 'An account with this email already exists.');
        }
        const passwordHash = await bcryptjs_1.default.hash(password, config_1.config.bcryptRounds);
        const user = await prisma.user.create({
            data: { name, email, passwordHash, timezone },
        });
        // Default retention setting
        await prisma.dataRetentionSetting.create({ data: { userId: user.id } });
        const token = (0, auth_1.signToken)({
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
    router.post('/signin', rateLimiter_1.authLimiter, async (req, res) => {
        const parsed = schemas_1.signInSchema.safeParse(req.body);
        if (!parsed.success) {
            throw new errorHandler_1.ApiError(400, 'Invalid sign-in data', parsed.error.flatten());
        }
        const { email, password } = parsed.data;
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user)
            throw new errorHandler_1.ApiError(401, 'Invalid email or password');
        const ok = await bcryptjs_1.default.compare(password, user.passwordHash);
        if (!ok)
            throw new errorHandler_1.ApiError(401, 'Invalid email or password');
        const token = (0, auth_1.signToken)({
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
    router.get('/me', auth_1.requireAuth, async (req, res) => {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userId },
            select: { id: true, email: true, name: true, role: true, timezone: true, createdAt: true },
        });
        if (!user)
            throw new errorHandler_1.ApiError(404, 'User not found');
        res.json({ user });
    });
    return router;
}
//# sourceMappingURL=auth.js.map