"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSocketServer = getSocketServer;
exports.initSocketServer = initSocketServer;
const socket_io_1 = require("socket.io");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const config_1 = require("./config");
const schemas_1 = require("./validators/schemas");
const contextClassifier_1 = require("./services/contextClassifier");
const deliveryService_1 = require("./services/deliveryService");
let io = null;
function getSocketServer() {
    return io;
}
function initSocketServer(httpServer, prisma) {
    io = new socket_io_1.Server(httpServer, {
        cors: {
            origin: config_1.config.clientOrigin,
            methods: ['GET', 'POST'],
            credentials: true,
        },
    });
    // Auth middleware
    io.use((socket, next) => {
        const token = socket.handshake.auth?.token;
        if (!token)
            return next(new Error('No token'));
        try {
            const payload = jsonwebtoken_1.default.verify(token, config_1.config.jwtSecret);
            socket.data.user = payload;
            next();
        }
        catch {
            next(new Error('Invalid token'));
        }
    });
    io.on('connection', (socket) => {
        const user = socket.data.user;
        console.log(`[ws] connected: ${user.email} (${socket.id})`);
        // Join personal room
        socket.join(`user:${user.userId}`);
        // Context snapshot upload
        socket.on('context:snapshot', async (raw) => {
            try {
                const parsed = schemas_1.contextSnapshotSchema.safeParse(raw);
                if (!parsed.success)
                    return;
                const data = parsed.data;
                const thresholds = await (0, contextClassifier_1.loadThresholds)(prisma, user.userId);
                const classified = (0, contextClassifier_1.classifyContext)(data, thresholds);
                await prisma.deviceContext.create({
                    data: {
                        userId: user.userId,
                        connectionType: data.connectionType ?? null,
                        effectiveType: data.effectiveType ?? null,
                        downlink: data.downlink ?? null,
                        rtt: data.rtt ?? null,
                        saveData: data.saveData ?? null,
                        batteryLevel: data.batteryLevel ?? null,
                        batteryCharging: data.batteryCharging ?? null,
                        latitude: data.latitude ?? null,
                        longitude: data.longitude ?? null,
                        speed: data.speed ?? null,
                        accuracy: data.accuracy ?? null,
                        pageVisibility: data.pageVisibility ?? null,
                        deviceType: data.deviceType ?? null,
                        isOnline: data.isOnline,
                        localHour: data.localHour,
                        timezone: data.timezone,
                        ...classified,
                    },
                });
                // Echo classified state back
                socket.emit('context:classified', classified);
            }
            catch (err) {
                console.error('[ws] context:snapshot error', err);
            }
        });
        // Message acknowledgements (system receipts — distinct from explicit recipient acknowledgement)
        socket.on('message:delivered', async ({ messageRecipientId }) => {
            try {
                await (0, deliveryService_1.markDelivered)(prisma, messageRecipientId);
                await prisma.assuranceEvent.create({
                    data: {
                        messageRecipientId,
                        type: 'DELIVERED',
                        detail: 'Delivered (system receipt — transport acknowledgement, not a recipient response).',
                        isSystemReceipt: true,
                    },
                }).catch(() => { });
            }
            catch { }
        });
        socket.on('message:read', async ({ messageRecipientId }) => {
            try {
                await (0, deliveryService_1.markRead)(prisma, messageRecipientId);
                await prisma.assuranceEvent.create({
                    data: {
                        messageRecipientId,
                        type: 'READ',
                        detail: 'Read (system receipt).',
                        isSystemReceipt: true,
                    },
                }).catch(() => { });
            }
            catch { }
        });
        socket.on('disconnect', () => {
            console.log(`[ws] disconnected: ${user.email}`);
        });
    });
    return io;
}
//# sourceMappingURL=socket.js.map