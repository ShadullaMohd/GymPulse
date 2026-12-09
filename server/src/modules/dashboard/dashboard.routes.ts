import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { asyncHandler, validateQuery } from '../../middleware/validate.js';
import * as dashboardController from './dashboard.controller.js';
import { dashboardQuerySchema } from './dashboard.service.js';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get(
  '/',
  validateQuery(dashboardQuerySchema),
  asyncHandler(dashboardController.summary),
);
