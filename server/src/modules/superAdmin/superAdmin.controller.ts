import type { Request, Response } from 'express';
import type { SuperAdminGymQueryInput, SuperAdminUserQueryInput } from '@fitledger/shared';
import { sendSuccess } from '../../utils/response.js';
import * as superAdminService from './superAdmin.service.js';

function requestMeta(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

export async function overview(_req: Request, res: Response) {
  const data = await superAdminService.getPlatformOverview();
  return sendSuccess(res, data);
}

export async function listGyms(req: Request, res: Response) {
  const query = res.locals.query as SuperAdminGymQueryInput;
  const result = await superAdminService.listGyms(query);
  return sendSuccess(res, result.items, { meta: result.meta });
}

export async function createGym(req: Request, res: Response) {
  const created = await superAdminService.provisionGym(
    req.superAdmin!.userId,
    req.body,
    requestMeta(req),
  );
  return sendSuccess(res, created, {
    statusCode: 201,
    message: 'Gym workspace and authorized owner account created',
  });
}

export async function getGym(req: Request, res: Response) {
  const data = await superAdminService.getGymDetails(req.params.id!);
  return sendSuccess(res, data);
}

export async function updateGymStatus(req: Request, res: Response) {
  const updated = await superAdminService.updateGymStatus(
    req.superAdmin!.userId,
    req.params.id!,
    req.body.isActive,
    requestMeta(req),
  );
  return sendSuccess(res, updated, {
    message: updated.isActive ? 'Gym activated' : 'Gym disabled',
  });
}

export async function updateGymFeatures(req: Request, res: Response) {
  const updated = await superAdminService.updateGymFeatures(
    req.superAdmin!.userId,
    req.params.id!,
    req.body,
    requestMeta(req),
  );
  return sendSuccess(res, updated, { message: 'Gym features updated' });
}

export async function addGymUser(req: Request, res: Response) {
  const user = await superAdminService.addAuthorizedUserToGym(
    req.superAdmin!.userId,
    req.params.id!,
    req.body,
    requestMeta(req),
  );
  return sendSuccess(res, user, {
    statusCode: 201,
    message: 'Authorized user added to gym',
  });
}

export async function listUsers(req: Request, res: Response) {
  const query = res.locals.query as SuperAdminUserQueryInput;
  const result = await superAdminService.listAuthorizedUsers(query);
  return sendSuccess(res, result.items, { meta: result.meta });
}

export async function updateUserStatus(req: Request, res: Response) {
  const updated = await superAdminService.updateAuthorizedUserStatus(
    req.superAdmin!.userId,
    req.params.userId!,
    req.body.isActive,
    requestMeta(req),
  );
  return sendSuccess(res, updated, {
    message: updated.isActive ? 'User access activated' : 'User access disabled',
  });
}

export async function resetUserPassword(req: Request, res: Response) {
  const result = await superAdminService.resetAuthorizedUserPassword(
    req.superAdmin!.userId,
    req.params.userId!,
    req.body.newPassword,
    requestMeta(req),
  );
  return sendSuccess(res, result, { message: 'User password reset successfully' });
}
