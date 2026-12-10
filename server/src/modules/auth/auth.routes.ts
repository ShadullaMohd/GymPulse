import { Router } from 'express';
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  verifyResetOtpSchema,
} from '@fitledger/shared';
import { requireCsrf, requireSession } from '../../middleware/auth.js';
import { strictAuthLimiter } from '../../middleware/rateLimit.js';
import { asyncHandler, validateBody } from '../../middleware/validate.js';
import * as authController from './auth.controller.js';

export const authRouter = Router();

authRouter.post('/register', asyncHandler(authController.registerDisabled));

authRouter.post(
  '/login',
  strictAuthLimiter,
  validateBody(loginSchema),
  asyncHandler(authController.login),
);

authRouter.post('/refresh', asyncHandler(authController.refresh));

authRouter.post('/logout', requireSession, requireCsrf, asyncHandler(authController.logout));

authRouter.post(
  '/forgot-password',
  strictAuthLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(authController.forgotPassword),
);

authRouter.post(
  '/verify-reset-otp',
  strictAuthLimiter,
  validateBody(verifyResetOtpSchema),
  asyncHandler(authController.verifyResetOtp),
);

authRouter.post(
  '/reset-password',
  strictAuthLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(authController.resetPassword),
);

authRouter.get('/me', requireSession, asyncHandler(authController.me));
