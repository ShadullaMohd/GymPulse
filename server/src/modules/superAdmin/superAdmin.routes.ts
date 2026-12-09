import { Router } from 'express';
import {
  superAdminAddGymUserSchema,
  superAdminCreateGymSchema,
  superAdminGymQuerySchema,
  superAdminResetUserPasswordSchema,
  superAdminUpdateGymFeaturesSchema,
  superAdminUpdateGymStatusSchema,
  superAdminUpdateUserStatusSchema,
  superAdminUserQuerySchema,
} from '@fitledger/shared';
import { requireCsrf, requireSuperAdmin } from '../../middleware/auth.js';
import {
  asyncHandler,
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../../middleware/validate.js';
import * as superAdminController from './superAdmin.controller.js';

export const superAdminRouter = Router();

superAdminRouter.use(requireSuperAdmin, requireCsrf);

superAdminRouter.get('/overview', asyncHandler(superAdminController.overview));

superAdminRouter.get(
  '/gyms',
  validateQuery(superAdminGymQuerySchema),
  asyncHandler(superAdminController.listGyms),
);
superAdminRouter.post(
  '/gyms',
  validateBody(superAdminCreateGymSchema),
  asyncHandler(superAdminController.createGym),
);
superAdminRouter.get(
  '/gyms/:id',
  validateUuidParam('id'),
  asyncHandler(superAdminController.getGym),
);
superAdminRouter.patch(
  '/gyms/:id/status',
  validateUuidParam('id'),
  validateBody(superAdminUpdateGymStatusSchema),
  asyncHandler(superAdminController.updateGymStatus),
);
superAdminRouter.patch(
  '/gyms/:id/features',
  validateUuidParam('id'),
  validateBody(superAdminUpdateGymFeaturesSchema),
  asyncHandler(superAdminController.updateGymFeatures),
);
superAdminRouter.post(
  '/gyms/:id/users',
  validateUuidParam('id'),
  validateBody(superAdminAddGymUserSchema),
  asyncHandler(superAdminController.addGymUser),
);

superAdminRouter.get(
  '/users',
  validateQuery(superAdminUserQuerySchema),
  asyncHandler(superAdminController.listUsers),
);
superAdminRouter.patch(
  '/users/:userId/status',
  validateUuidParam('userId'),
  validateBody(superAdminUpdateUserStatusSchema),
  asyncHandler(superAdminController.updateUserStatus),
);
superAdminRouter.post(
  '/users/:userId/reset-password',
  validateUuidParam('userId'),
  validateBody(superAdminResetUserPasswordSchema),
  asyncHandler(superAdminController.resetUserPassword),
);
