import { Router } from 'express';
import { requireAuth, requireFeature } from '../../middleware/auth.js';
import { asyncHandler, validateQuery } from '../../middleware/validate.js';
import { auditQuerySchema, listAuditLogs } from './audit.controller.js';

export const auditRouter = Router();

auditRouter.use(requireAuth, requireFeature('auditLogs'));

auditRouter.get('/', validateQuery(auditQuerySchema), asyncHandler(listAuditLogs));
