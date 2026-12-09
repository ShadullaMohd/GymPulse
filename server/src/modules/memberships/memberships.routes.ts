import { Router } from 'express';
import {
  assignMembershipSchema,
  cancelMembershipSchema,
  extendMembershipSchema,
  membershipQuerySchema,
  renewMembershipSchema,
  upgradeMembershipSchema,
} from '@fitledger/shared';
import { requireAuth, requireCsrf, requireFeature } from '../../middleware/auth.js';
import {
  asyncHandler,
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../../middleware/validate.js';
import * as membershipsController from './memberships.controller.js';

export const membershipsRouter = Router();

membershipsRouter.use(requireAuth, requireFeature('expiries'), requireCsrf);

membershipsRouter.get(
  '/',
  validateQuery(membershipQuerySchema),
  asyncHandler(membershipsController.list),
);

membershipsRouter.post(
  '/assign',
  validateBody(assignMembershipSchema),
  asyncHandler(membershipsController.assign),
);

membershipsRouter.post(
  '/:id/renew',
  validateUuidParam('id'),
  validateBody(renewMembershipSchema),
  asyncHandler(membershipsController.renew),
);

membershipsRouter.post(
  '/:id/extend',
  validateUuidParam('id'),
  validateBody(extendMembershipSchema),
  asyncHandler(membershipsController.extend),
);

membershipsRouter.post(
  '/:id/upgrade',
  validateUuidParam('id'),
  validateBody(upgradeMembershipSchema),
  asyncHandler(membershipsController.upgrade),
);

membershipsRouter.post(
  '/:id/cancel',
  validateUuidParam('id'),
  validateBody(cancelMembershipSchema),
  asyncHandler(membershipsController.cancel),
);
