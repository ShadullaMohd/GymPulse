import { Router } from 'express';
import { requireAuth, requireFeature } from '../../middleware/auth.js';
import { asyncHandler, validateQuery } from '../../middleware/validate.js';
import * as reportsController from './reports.controller.js';
import { reportQuerySchema } from './reports.service.js';

export const reportsRouter = Router();

reportsRouter.use(requireAuth, requireFeature('reports'));

reportsRouter.get(
  '/summary',
  validateQuery(reportQuerySchema),
  asyncHandler(reportsController.summary),
);
reportsRouter.get(
  '/export.csv',
  validateQuery(reportQuerySchema),
  asyncHandler(reportsController.exportCsv),
);
reportsRouter.get(
  '/export.pdf',
  validateQuery(reportQuerySchema),
  asyncHandler(reportsController.exportPdf),
);
