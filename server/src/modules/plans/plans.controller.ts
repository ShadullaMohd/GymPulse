import type { Request, Response } from 'express';
import { PlanStatus } from '@prisma/client';
import { sendSuccess } from '../../utils/response.js';
import * as plansService from './plans.service.js';

export async function list(req: Request, res: Response) {
  const rawStatus = typeof req.query.status === 'string' ? req.query.status : undefined;
  const status =
    rawStatus === PlanStatus.ACTIVE || rawStatus === PlanStatus.INACTIVE ? rawStatus : undefined;
  const plans = await plansService.listPlans(req.auth!.gymId, status);
  return sendSuccess(res, plans);
}

export async function create(req: Request, res: Response) {
  const plan = await plansService.createPlan(req.auth!.gymId, req.auth!.userId, req.body);
  return sendSuccess(res, plan, { statusCode: 201, message: 'Membership plan created' });
}

export async function update(req: Request, res: Response) {
  const plan = await plansService.updatePlan(
    req.auth!.gymId,
    req.params.id!,
    req.auth!.userId,
    req.body,
  );
  return sendSuccess(res, plan, { message: 'Membership plan updated' });
}

export async function remove(req: Request, res: Response) {
  const result = await plansService.deletePlan(req.auth!.gymId, req.params.id!, req.auth!.userId);
  return sendSuccess(res, result, { message: 'Membership plan deleted' });
}
