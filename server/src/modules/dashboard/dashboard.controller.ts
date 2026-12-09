import type { Request, Response } from 'express';
import type { DashboardQueryInput } from './dashboard.service.js';
import { sendSuccess } from '../../utils/response.js';
import * as dashboardService from './dashboard.service.js';

export async function summary(req: Request, res: Response) {
  const query = res.locals.query as DashboardQueryInput;
  const data = await dashboardService.getDashboardSummary(
    req.auth!.gymId,
    req.auth!.timezone,
    req.auth!.expiryThresholdDays,
    query,
  );
  return sendSuccess(res, data);
}
