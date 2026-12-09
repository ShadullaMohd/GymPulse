import { Router } from 'express';
import {
  sendManualReminderSchema,
  updateWhatsAppConfigSchema,
  whatsappLogsQuerySchema,
} from '@fitledger/shared';
import { requireAuth, requireCsrf, requireFeature, requireRole } from '../../middleware/auth.js';
import { asyncHandler, validateBody, validateQuery } from '../../middleware/validate.js';
import * as whatsappController from './whatsapp.controller.js';

export const whatsappRouter = Router();

whatsappRouter.use(requireAuth, requireFeature('whatsapp'), requireCsrf);

whatsappRouter.get('/config', asyncHandler(whatsappController.getConfig));
whatsappRouter.put(
  '/config',
  requireRole('OWNER', 'MANAGER'),
  validateBody(updateWhatsAppConfigSchema),
  asyncHandler(whatsappController.updateConfig),
);
whatsappRouter.post(
  '/reminders/send',
  validateBody(sendManualReminderSchema),
  asyncHandler(whatsappController.sendManualReminder),
);
whatsappRouter.get(
  '/logs',
  validateQuery(whatsappLogsQuerySchema),
  asyncHandler(whatsappController.listLogs),
);
whatsappRouter.get('/jobs', asyncHandler(whatsappController.listJobs));
whatsappRouter.post(
  '/jobs/run',
  requireRole('OWNER', 'MANAGER'),
  asyncHandler(whatsappController.runAutomationNow),
);
