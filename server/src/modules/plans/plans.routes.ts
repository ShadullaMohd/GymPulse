import { Router } from 'express';
import { createPlanSchema, updatePlanSchema } from '@fitledger/shared';
import { requireAuth, requireCsrf, requireFeature } from '../../middleware/auth.js';
import { asyncHandler, validateBody, validateUuidParam } from '../../middleware/validate.js';
import * as plansController from './plans.controller.js';

export const plansRouter = Router();

plansRouter.use(requireAuth, requireFeature('plans'), requireCsrf);

plansRouter.get('/', asyncHandler(plansController.list));
plansRouter.post('/', validateBody(createPlanSchema), asyncHandler(plansController.create));
plansRouter.patch(
  '/:id',
  validateUuidParam('id'),
  validateBody(updatePlanSchema),
  asyncHandler(plansController.update),
);
plansRouter.delete('/:id', validateUuidParam('id'), asyncHandler(plansController.remove));
