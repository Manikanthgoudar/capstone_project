"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const config_1 = require("./config");
const errorHandler_1 = require("./middleware/errorHandler");
const rateLimiter_1 = require("./middleware/rateLimiter");
const auth_1 = require("./routes/auth");
const context_1 = require("./routes/context");
const messages_1 = require("./routes/messages");
const policies_1 = require("./routes/policies");
const tracking_1 = require("./routes/tracking");
const analytics_1 = require("./routes/analytics");
const settings_1 = require("./routes/settings");
const trust_1 = require("./routes/trust");
const assurance_1 = require("./routes/assurance");
function createApp(prisma) {
    const app = (0, express_1.default)();
    app.use((0, helmet_1.default)({
        contentSecurityPolicy: false, // let frontend handle its own CSP
    }));
    app.use((0, cors_1.default)({
        origin: config_1.config.clientOrigin,
        credentials: true,
    }));
    app.use(express_1.default.json({ limit: '5mb' }));
    app.use(rateLimiter_1.apiLimiter);
    // Routes
    app.use('/api/auth', (0, auth_1.authRoutes)(prisma));
    app.use('/api/context', (0, context_1.contextRoutes)(prisma));
    app.use('/api/messages', (0, messages_1.messageRoutes)(prisma));
    app.use('/api/policies', (0, policies_1.policyRoutes)(prisma));
    app.use('/api/tracking', (0, tracking_1.trackingRoutes)(prisma));
    app.use('/api/analytics', (0, analytics_1.analyticsRoutes)(prisma));
    const { router: settingsRouter, emailTrackingRouter } = (0, settings_1.settingsRoutes)(prisma);
    app.use('/api/settings', settingsRouter);
    app.use('/api/track', emailTrackingRouter);
    app.use('/api/trust', (0, trust_1.trustRoutes)(prisma));
    app.use('/api/assurance', (0, assurance_1.assuranceRoutes)(prisma));
    app.get('/api/health', (_req, res) => {
        res.json({ status: 'ok', uptime: process.uptime() });
    });
    app.use(errorHandler_1.errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map