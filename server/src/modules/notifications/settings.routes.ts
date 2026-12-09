import { Router } from 'express';
import {
  changePasswordSchema,
  updateNotificationPreferencesSchema,
  updateUserProfileSchema,
} from '@fitledger/shared';
import { requireAuth, requireCsrf } from '../../middleware/auth.js';
import { asyncHandler, validateBody } from '../../middleware/validate.js';
import * as settingsController from './settings.controller.js';

export const settingsRouter = Router();

settingsRouter.use(requireAuth, requireCsrf);

settingsRouter.put(
  '/profile',
  validateBody(updateUserProfileSchema),
  asyncHandler(settingsController.updateProfile),
);
settingsRouter.post(
  '/change-password',
  validateBody(changePasswordSchema),
  asyncHandler(settingsController.changePassword),
);
settingsRouter.get('/notifications', asyncHandler(settingsController.getNotifications));
settingsRouter.put(
  '/notifications',
  validateBody(updateNotificationPreferencesSchema),
  asyncHandler(settingsController.updateNotifications),
);
