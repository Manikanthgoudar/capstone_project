"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const client_1 = require("@prisma/client");
const app_1 = require("./app");
const socket_1 = require("./socket");
const queueService_1 = require("./services/queueService");
const config_1 = require("./config");
async function main() {
    // Prevent unhandled promise rejections from crashing the process.
    // Express async routes that throw should use asyncHandler or call next(err);
    // this is a final safety net.
    process.on('unhandledRejection', (reason) => {
        console.error('[server] Unhandled rejection (non-fatal):', reason);
    });
    const prisma = new client_1.PrismaClient();
    try {
        await prisma.$connect();
        console.log('[db] Connected to PostgreSQL');
    }
    catch (err) {
        console.error('[db] Failed to connect:', err);
        process.exit(1);
    }
    const app = (0, app_1.createApp)(prisma);
    const httpServer = http_1.default.createServer(app);
    (0, socket_1.initSocketServer)(httpServer, prisma);
    console.log('[ws] Socket.IO server initialized');
    const worker = (0, queueService_1.startWorker)(prisma);
    console.log('[queue] BullMQ worker started');
    httpServer.listen(config_1.config.port, () => {
        console.log(`[server] Running on http://localhost:${config_1.config.port}`);
    });
    async function shutdown() {
        console.log('[server] Shutting down...');
        await worker.close();
        await prisma.$disconnect();
        process.exit(0);
    }
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}
main().catch((err) => {
    console.error('[server] Fatal error:', err);
    process.exit(1);
});
//# sourceMappingURL=index.js.map