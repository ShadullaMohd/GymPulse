import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response.js';
import * as settingsService from './settings.service.js';

export async function updateProfile(req: Request, res: Response) {
  const user = await settingsService.updateUserProfile(
    req.auth!.userId,
    req.auth!.gymId,
    req.body,
  );
  return sendSuccess(res, { ...user, role: req.auth!.role }, { message: 'Profile updated' });
}

export async function changePassword(req: Request, res: Response) {
  const result = await settingsService.changeUserPassword(
    req.auth!.userId,
    req.auth!.gymId,
    req.auth!.sessionId,
    req.body,
  );
  return sendSuccess(res, result, { message: 'Password updated successfully' });
}

export async function getNotifications(req: Request, res: Response) {
  const prefs = await settingsService.getNotificationPreferences(
    req.auth!.gymId,
    req.auth!.userId,
  );
  return sendSuccess(res, prefs);
}

export async function updateNotifications(req: Request, res: Response) {
  const prefs = await settingsService.updateNotificationPreferences(
    req.auth!.gymId,
    req.auth!.userId,
    req.body,
  );
  return sendSuccess(res, prefs, { message: 'Notification preferences saved' });
}
