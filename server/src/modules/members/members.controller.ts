import type { Request, Response } from 'express';
import { getTodayInTimezone, type MemberQueryInput } from '@fitledger/shared';
import { uploadsDir } from '../../config/paths.js';
import { BadRequestError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import * as membersService from './members.service.js';

export async function list(req: Request, res: Response) {
  const query = res.locals.query as MemberQueryInput;
  const result = await membersService.listMembers(
    req.auth!.gymId,
    req.auth!.timezone,
    req.auth!.expiryThresholdDays,
    query,
  );
  return sendSuccess(res, result.items, { meta: result.meta });
}

export async function exportCsv(req: Request, res: Response) {
  const query = res.locals.query as MemberQueryInput;
  const csv = await membersService.exportMembersCsv(
    req.auth!.gymId,
    req.auth!.timezone,
    req.auth!.expiryThresholdDays,
    query,
  );
  const dateStr = getTodayInTimezone(req.auth!.timezone);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="gympulse-members-${dateStr}.csv"`);
  return res.status(200).send(csv);
}

export async function create(req: Request, res: Response) {
  const member = await membersService.createMember(req.auth!.gymId, req.auth!.userId, req.body);
  return sendSuccess(res, member, { statusCode: 201, message: 'Member created successfully' });
}

export async function profile(req: Request, res: Response) {
  const data = await membersService.getMemberProfile(
    req.auth!.gymId,
    req.params.id!,
    req.auth!.timezone,
    req.auth!.expiryThresholdDays,
  );
  return sendSuccess(res, data);
}

export async function update(req: Request, res: Response) {
  const member = await membersService.updateMember(
    req.auth!.gymId,
    req.params.id!,
    req.auth!.userId,
    req.body,
  );
  return sendSuccess(res, member, { message: 'Member updated successfully' });
}

export async function uploadPhoto(req: Request, res: Response) {
  if (!req.file) {
    throw new BadRequestError('Please select a valid image file (JPEG, PNG, or WebP, max 2 MB)');
  }
  const photoUrl = `/uploads/members/${req.file.filename}`;
  const updated = await membersService.setMemberPhoto(
    req.auth!.gymId,
    req.params.id!,
    req.auth!.userId,
    photoUrl,
    uploadsDir,
  );
  return sendSuccess(res, { profilePhotoUrl: updated.profilePhotoUrl }, {
    message: 'Profile photo updated',
  });
}

export async function archive(req: Request, res: Response) {
  const updated = await membersService.archiveMember(
    req.auth!.gymId,
    req.params.id!,
    req.auth!.userId,
    true,
  );
  return sendSuccess(res, updated, { message: 'Member archived successfully' });
}

export async function restore(req: Request, res: Response) {
  const updated = await membersService.archiveMember(
    req.auth!.gymId,
    req.params.id!,
    req.auth!.userId,
    false,
  );
  return sendSuccess(res, updated, { message: 'Member restored successfully' });
}
