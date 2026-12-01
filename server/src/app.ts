import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { PrismaClient } from '@prisma/client';
import { config } from './config';
import { errorHandler } from './middleware/errorHandler';
import { apiLimiter } from './middleware/rateLimiter';
import { authRoutes } from './routes/auth';
import { contextRoutes } from './routes/context';
import { messageRoutes } from './routes/messages';
import { policyRoutes } from './routes/policies';
import { trackingRoutes } from './routes/tracking';
import { analyticsRoutes } from './routes/analytics';
import { settingsRoutes } from './routes/settings';
import { trustRoutes } from './routes/trust';
import { assuranceRoutes } from './routes/assurance';

export function createApp(prisma: PrismaClient): express.Application {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false, // let frontend handle its own CSP
    })
  );
  app.use(
    cors({
      origin: config.clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(apiLimiter);

  // Routes
  app.use('/api/auth', authRoutes(prisma));
  app.use('/api/context', contextRoutes(prisma));
  app.use('/api/messages', messageRoutes(prisma));
  app.use('/api/policies', policyRoutes(prisma));
  app.use('/api/tracking', trackingRoutes(prisma));
  app.use('/api/analytics', analyticsRoutes(prisma));
  const { router: settingsRouter, emailTrackingRouter } = settingsRoutes(prisma);
  app.use('/api/settings', settingsRouter);
  app.use('/api/track', emailTrackingRouter);
  app.use('/api/trust', trustRoutes(prisma));
  app.use('/api/assurance', assuranceRoutes(prisma));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
  });

  app.use(errorHandler);

  return app;
}
