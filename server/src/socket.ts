import { Server as HttpServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { config } from './config';
import { contextSnapshotSchema } from './validators/schemas';
import { classifyContext, loadThresholds } from './services/contextClassifier';
import { markDelivered, markRead } from './services/deliveryService';

let io: SocketServer | null = null;

export function getSocketServer(): SocketServer | null {
  return io;
}

export function initSocketServer(httpServer: HttpServer, prisma: PrismaClient): SocketServer {
  io = new SocketServer(httpServer, {
    cors: {
      origin: config.clientOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Auth middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error('No token'));
    try {
      const payload = jwt.verify(token, config.jwtSecret) as { userId: string; email: string; name: string; role: string };
      socket.data.user = payload;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    console.log(`[ws] connected: ${user.email} (${socket.id})`);

    // Join personal room
    socket.join(`user:${user.userId}`);

    // Context snapshot upload
    socket.on('context:snapshot', async (raw: unknown) => {
      try {
        const parsed = contextSnapshotSchema.safeParse(raw);
        if (!parsed.success) return;
        const data = parsed.data;

        const thresholds = await loadThresholds(prisma, user.userId);
        const classified = classifyContext(data, thresholds);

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
      } catch (err) {
        console.error('[ws] context:snapshot error', err);
      }
    });

    // Message acknowledgements (system receipts — distinct from explicit recipient acknowledgement)
    socket.on('message:delivered', async ({ messageRecipientId }: { messageRecipientId: string }) => {
      try {
        await markDelivered(prisma, messageRecipientId);
        await prisma.assuranceEvent.create({
          data: {
            messageRecipientId,
            type: 'DELIVERED',
            detail: 'Delivered (system receipt — transport acknowledgement, not a recipient response).',
            isSystemReceipt: true,
          },
        }).catch(() => {});
      } catch {}
    });

    socket.on('message:read', async ({ messageRecipientId }: { messageRecipientId: string }) => {
      try {
        await markRead(prisma, messageRecipientId);
        await prisma.assuranceEvent.create({
          data: {
            messageRecipientId,
            type: 'READ',
            detail: 'Read (system receipt).',
            isSystemReceipt: true,
          },
        }).catch(() => {});
      } catch {}
    });

    socket.on('disconnect', () => {
      console.log(`[ws] disconnected: ${user.email}`);
    });
  });

  return io;
}
