import type { Request, Response } from 'express';
import { getTodayInTimezone } from '@fitledger/shared';
import { uploadsDir } from '../../config/paths.js';
import { BadRequestError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import * as gymsService from './gyms.service.js';

export async function getCurrent(req: Request, res: Response) {
  const gym = await gymsService.getCurrentGym(req.auth!.gymId);
  return sendSuccess(res, gym);
}

export async function updateCurrent(req: Request, res: Response) {
  const gym = await gymsService.updateCurrentGym(
    req.auth!.gymId,
    req.auth!.userId,
    req.body,
  );
  return sendSuccess(res, gym, { message: 'Gym settings updated successfully' });
}

export async function uploadLogo(req: Request, res: Response) {
  if (!req.file) {
    throw new BadRequestError('Please upload a valid PNG, JPEG, or WebP logo image (max 2 MB)');
  }
  const logoUrl = `/uploads/logos/${req.file.filename}`;
  const gym = await gymsService.setGymLogo(
    req.auth!.gymId,
    req.auth!.userId,
    logoUrl,
    uploadsDir,
  );
  return sendSuccess(res, gym, { message: 'Gym logo updated successfully' });
}

export async function exportData(req: Request, res: Response) {
  const payload = await gymsService.exportFullGymData(req.auth!.gymId, req.auth!.userId);
  const dateStr = getTodayInTimezone(req.auth!.timezone);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="gympulse-backup-${dateStr}.json"`,
  );
  return res.status(200).send(JSON.stringify(payload, null, 2));
}
