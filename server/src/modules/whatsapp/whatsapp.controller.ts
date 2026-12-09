import type { Request, Response } from 'express';
import type { WhatsAppLogsQueryInput } from '@fitledger/shared';
import { runGymAutomationCycle } from '../../jobs/jobs.handlers.js';
import { sendSuccess } from '../../utils/response.js';
import * as whatsappService from './whatsapp.service.js';

export async function getConfig(req: Request, res: Response) {
  const cfg = await whatsappService.getWhatsAppConfig(req.auth!.gymId);
  return sendSuccess(res, cfg);
}

export async function updateConfig(req: Request, res: Response) {
  const cfg = await whatsappService.updateWhatsAppConfig(
    req.auth!.gymId,
    req.auth!.userId,
    req.body,
  );
  return sendSuccess(res, cfg, { message: 'WhatsApp settings saved' });
}

export async function sendManualReminder(req: Request, res: Response) {
  const log = await whatsappService.sendManualExpiryReminder(
    req.auth!.gymId,
    req.body.membershipId,
    req.auth!.userId,
  );
  return sendSuccess(res, log, { message: 'WhatsApp reminder sent successfully' });
}

export async function listLogs(req: Request, res: Response) {
  const query = res.locals.query as WhatsAppLogsQueryInput;
  const result = await whatsappService.listWhatsAppLogs(req.auth!.gymId, query);
  return sendSuccess(res, result.items, { meta: result.meta });
}

export async function listJobs(req: Request, res: Response) {
  const logs = await whatsappService.listJobLogs(req.auth!.gymId);
  return sendSuccess(res, logs);
}

export async function runAutomationNow(req: Request, res: Response) {
  const result = await runGymAutomationCycle(req.auth!.gymId);
  return sendSuccess(res, result, {
    message: 'Membership status check and reminder cycle completed',
  });
}
