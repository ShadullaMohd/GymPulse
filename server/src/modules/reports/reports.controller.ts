import type { Request, Response } from 'express';
import type { ReportQueryInput } from './reports.service.js';
import { sendSuccess } from '../../utils/response.js';
import * as reportsService from './reports.service.js';

export async function summary(req: Request, res: Response) {
  const query = res.locals.query as ReportQueryInput;
  const data = await reportsService.generateReportSummary(
    req.auth!.gymId,
    req.auth!.timezone,
    req.auth!.expiryThresholdDays,
    query,
  );
  return sendSuccess(res, data);
}

export async function exportCsv(req: Request, res: Response) {
  const query = res.locals.query as ReportQueryInput;
  const { filename, csv } = await reportsService.exportReportCsv(
    req.auth!.gymId,
    req.auth!.timezone,
    req.auth!.expiryThresholdDays,
    query,
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(csv);
}

export async function exportPdf(req: Request, res: Response) {
  const query = res.locals.query as ReportQueryInput;
  const { filename, buffer } = await reportsService.exportReportPdf(
    req.auth!.gymId,
    req.auth!.timezone,
    req.auth!.expiryThresholdDays,
    query,
  );
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(buffer);
}
