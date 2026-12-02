import { Server as HttpServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import { PrismaClient } from '@prisma/client';
export declare function getSocketServer(): SocketServer | null;
export declare function initSocketServer(httpServer: HttpServer, prisma: PrismaClient): SocketServer;
//# sourceMappingURL=socket.d.ts.map