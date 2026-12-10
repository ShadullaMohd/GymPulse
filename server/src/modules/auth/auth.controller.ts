import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import {
  clearAuthCookies,
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
} from '../../middleware/auth.js';
import { generateRandomToken } from '../../utils/crypto.js';
import { ForbiddenError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import * as authService from './auth.service.js';

function extractRequestMeta(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

export async function registerDisabled(_req: Request, _res: Response) {
  throw new ForbiddenError(
    'Public self-registration is disabled. Contact the GymPulse Super Admin to authorize your email or phone number.',
    'PUBLIC_REGISTRATION_DISABLED',
  );
}

export async function login(req: Request, res: Response) {
  const result = await authService.loginUser(req.body, extractRequestMeta(req));
  const csrfToken = setAuthCookies(res, result.accessToken, result.refreshToken);
  return sendSuccess(
    res,
    { user: result.user, gym: result.gym, csrfToken },
    { message: 'Signed in successfully' },
  );
}

export async function refresh(req: Request, res: Response) {
  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const result = await authService.refreshAuthSession(rawRefresh);
  const existingCsrf = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const csrfToken = setAuthCookies(res, result.accessToken, result.refreshToken, existingCsrf);
  return sendSuccess(res, { user: result.user, gym: result.gym, csrfToken });
}

export async function logout(req: Request, res: Response) {
  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const sessionId = req.superAdmin?.sessionId ?? req.auth?.sessionId;
  await authService.logoutSession(sessionId, rawRefresh);
  clearAuthCookies(res);
  return sendSuccess(res, { loggedOut: true }, { message: 'Signed out successfully' });
}

export async function forgotPassword(req: Request, res: Response) {
  const result = await authService.requestPasswordReset(req.body);
  return sendSuccess(res, result, {
    message:
      'If an account exists for that email, a 6-digit verification OTP has been sent to your mail.',
  });
}

export async function verifyResetOtp(req: Request, res: Response) {
  const result = await authService.verifyPasswordResetOtp(req.body);
  return sendSuccess(res, result, {
    message: 'OTP verified successfully. Please set your new password.',
  });
}

export async function resetPassword(req: Request, res: Response) {
  await authService.resetUserPassword(req.body, extractRequestMeta(req));
  clearAuthCookies(res);
  return sendSuccess(
    res,
    { reset: true },
    { message: 'Password updated successfully. Please sign in with your new password.' },
  );
}

export async function me(req: Request, res: Response) {
  const userId = req.superAdmin?.userId ?? req.auth!.userId;
  const gymId = req.superAdmin ? null : req.auth!.gymId;
  const profile =
    req.sessionProfile ?? (await authService.getAuthenticatedProfile(userId, gymId));

  let csrfToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  if (!csrfToken) {
    csrfToken = generateRandomToken(24);
    res.cookie(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      secure: env.COOKIE_SECURE,
      sameSite: 'lax',
      path: '/',
    });
  }
  return sendSuccess(res, { ...profile, csrfToken });
}
