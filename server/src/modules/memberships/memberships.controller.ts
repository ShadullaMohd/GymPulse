import type { Request, Response } from 'express';
import type { MembershipQueryInput } from '@fitledger/shared';
import { sendSuccess } from '../../utils/response.js';
import * as membershipsService from './memberships.service.js';

function runtimeCtx(req: Request) {
  return {
    gymId: req.auth!.gymId,
    userId: req.auth!.userId,
    timezone: req.auth!.timezone,
    expiryThresholdDays: req.auth!.expiryThresholdDays,
  };
}

export async function list(req: Request, res: Response) {
  const query = res.locals.query as MembershipQueryInput;
  const result = await membershipsService.listMemberships(
    req.auth!.gymId,
    req.auth!.timezone,
    req.auth!.expiryThresholdDays,
    query,
  );
  return sendSuccess(
    res,
    { items: result.items, tabCounts: result.tabCounts },
    { meta: result.meta },
  );
}

export async function assign(req: Request, res: Response) {
  const membership = await membershipsService.assignMembership(runtimeCtx(req), req.body);
  return sendSuccess(res, membership, {
    statusCode: 201,
    message: 'Membership assigned successfully',
  });
}

export async function renew(req: Request, res: Response) {
  const membership = await membershipsService.renewMembership(
    runtimeCtx(req),
    req.params.id!,
    req.body,
  );
  return sendSuccess(res, membership, {
    statusCode: 201,
    message: 'Membership renewed successfully',
  });
}

export async function extend(req: Request, res: Response) {
  const membership = await membershipsService.extendMembership(
    runtimeCtx(req),
    req.params.id!,
    req.body,
  );
  return sendSuccess(res, membership, { message: 'Membership extended successfully' });
}

export async function upgrade(req: Request, res: Response) {
  const membership = await membershipsService.upgradeMembership(
    runtimeCtx(req),
    req.params.id!,
    req.body,
  );
  return sendSuccess(res, membership, {
    statusCode: 201,
    message: 'Membership upgraded successfully',
  });
}

export async function cancel(req: Request, res: Response) {
  const membership = await membershipsService.cancelMembership(
    runtimeCtx(req),
    req.params.id!,
    req.body,
  );
  return sendSuccess(res, membership, { message: 'Membership cancelled' });
}
