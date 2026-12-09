import { Router } from 'express';
import {
  paymentQuerySchema,
  recordPaymentSchema,
  refundPaymentSchema,
  settlePendingPaymentSchema,
} from '@fitledger/shared';
import { requireAuth, requireCsrf, requireFeature } from '../../middleware/auth.js';
import {
  asyncHandler,
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../../middleware/validate.js';
import * as paymentsController from './payments.controller.js';

export const paymentsRouter = Router();

paymentsRouter.use(requireAuth, requireFeature('payments'), requireCsrf);

paymentsRouter.get('/', validateQuery(paymentQuerySchema), asyncHandler(paymentsController.list));
paymentsRouter.get('/outstanding', asyncHandler(paymentsController.outstanding));
paymentsRouter.post('/', validateBody(recordPaymentSchema), asyncHandler(paymentsController.create));
paymentsRouter.post('/refund', validateBody(refundPaymentSchema), asyncHandler(paymentsController.refund));
paymentsRouter.post(
  '/:id/settle',
  validateUuidParam('id'),
  validateBody(settlePendingPaymentSchema),
  asyncHandler(paymentsController.settle),
);
paymentsRouter.get('/:id/receipt', validateUuidParam('id'), asyncHandler(paymentsController.receipt));
paymentsRouter.get('/:id/receipt.pdf', validateUuidParam('id'), asyncHandler(paymentsController.receiptPdf));
