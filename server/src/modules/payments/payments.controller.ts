import type { Request, Response } from 'express';
import type { PaymentQueryInput } from '@fitledger/shared';
import { sendSuccess } from '../../utils/response.js';
import * as paymentsService from './payments.service.js';

export async function list(req: Request, res: Response) {
  const query = res.locals.query as PaymentQueryInput;
  const result = await paymentsService.listPayments(
    req.auth!.gymId,
    req.auth!.timezone,
    query,
  );
  return sendSuccess(
    res,
    { items: result.items, summary: result.summary },
    { meta: result.meta },
  );
}

export async function outstanding(req: Request, res: Response) {
  const items = await paymentsService.listOutstandingMemberships(req.auth!.gymId);
  return sendSuccess(res, items);
}

export async function create(req: Request, res: Response) {
  const headerKey = req.header('idempotency-key');
  const result = await paymentsService.recordPayment(
    req.auth!.gymId,
    req.auth!.userId,
    req.body,
    headerKey,
  );
  return sendSuccess(res, result.payment, {
    statusCode: result.duplicate ? 200 : 201,
    message: result.duplicate
      ? 'Payment already recorded (idempotent replay)'
      : 'Payment recorded successfully',
  });
}

export async function refund(req: Request, res: Response) {
  const headerKey = req.header('idempotency-key');
  const result = await paymentsService.recordRefund(
    req.auth!.gymId,
    req.auth!.userId,
    req.body,
    headerKey,
  );
  return sendSuccess(res, result.payment, {
    statusCode: result.duplicate ? 200 : 201,
    message: 'Refund recorded successfully',
  });
}

export async function settle(req: Request, res: Response) {
  const updated = await paymentsService.settlePendingPayment(
    req.auth!.gymId,
    req.params.id!,
    req.auth!.userId,
    req.body,
  );
  return sendSuccess(res, updated, { message: 'Pending payment marked as completed' });
}

export async function receipt(req: Request, res: Response) {
  const data = await paymentsService.getPaymentReceiptData(req.auth!.gymId, req.params.id!);
  return sendSuccess(res, data);
}

export async function receiptPdf(req: Request, res: Response) {
  const { receiptNumber, buffer } = await paymentsService.getPaymentReceiptPdf(
    req.auth!.gymId,
    req.params.id!,
  );
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="gympulse-receipt-${receiptNumber}.pdf"`);
  return res.status(200).send(buffer);
}
