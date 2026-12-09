import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { auditRouter } from '../modules/audit/audit.routes.js';
import { authRouter } from '../modules/auth/auth.routes.js';
import { dashboardRouter } from '../modules/dashboard/dashboard.routes.js';
import { gymsRouter } from '../modules/gyms/gyms.routes.js';
import { membersRouter } from '../modules/members/members.routes.js';
import { membershipsRouter } from '../modules/memberships/memberships.routes.js';
import { settingsRouter } from '../modules/notifications/settings.routes.js';
import { paymentsRouter } from '../modules/payments/payments.routes.js';
import { plansRouter } from '../modules/plans/plans.routes.js';
import { reportsRouter } from '../modules/reports/reports.routes.js';
import { superAdminRouter } from '../modules/superAdmin/superAdmin.routes.js';
import { whatsappRouter } from '../modules/whatsapp/whatsapp.routes.js';
import { sendSuccess } from '../utils/response.js';

export const apiRouter = Router();

apiRouter.get('/health', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  return sendSuccess(res, {
    status: 'ok',
    service: 'fitledger-api',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/super-admin', superAdminRouter);
apiRouter.use('/gyms', gymsRouter);
apiRouter.use('/settings', settingsRouter);
apiRouter.use('/audit-logs', auditRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/plans', plansRouter);
apiRouter.use('/members', membersRouter);
apiRouter.use('/memberships', membershipsRouter);
apiRouter.use('/payments', paymentsRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/whatsapp', whatsappRouter);
