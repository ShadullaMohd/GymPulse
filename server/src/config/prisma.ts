import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

declare global {
  var __fitledgerPrisma: PrismaClient | undefined;
}

export const prisma =
  globalThis.__fitledgerPrisma ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    transactionOptions: {
      maxWait: 10_000,
      timeout: 25_000,
    },
  });

if (!env.isProd) {
  globalThis.__fitledgerPrisma = prisma;
}
