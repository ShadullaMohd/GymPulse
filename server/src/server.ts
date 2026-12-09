import fs from 'node:fs';
import { createApp, uploadsDir } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { createJobScheduler } from './jobs/jobs.scheduler.js';
import { bootstrapSuperAdminIfConfigured } from './modules/auth/auth.service.js';

async function bootstrap() {
  fs.mkdirSync(uploadsDir, { recursive: true });

  await prisma.$connect();
  logger.info('Connected to PostgreSQL');

  await bootstrapSuperAdminIfConfigured();

  const scheduler = env.SCHEDULER_ENABLED ? createJobScheduler() : null;
  if (scheduler) {
    await scheduler.start();
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV, schedulerMode: scheduler?.mode ?? 'disabled' },
      'FitLedger API server listening',
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down FitLedger API server');
    if (scheduler) {
      await scheduler.stop();
    }
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start FitLedger API server');
  process.exit(1);
});
