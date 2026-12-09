import { z } from 'zod';
import { PAYMENT_METHODS, PAYMENT_RECORD_STATUSES, PAYMENT_TYPES } from '../constants/domain.js';
import { optionalCalendarDateSchema, optionalTrimmedString, paginationQuerySchema } from './common.js';

export const recordPaymentSchema = z.object({
  membershipId: z.string().uuid('Select a valid membership'),
  amount: z
    .number({ invalid_type_error: 'Amount must be a number' })
    .positive('Amount must be greater than zero')
    .max(10_000_000),
  paymentDate: z.string().datetime().optional(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  transactionReference: optionalTrimmedString(120),
  status: z.enum(['COMPLETED', 'PENDING']).optional(),
  notes: optionalTrimmedString(1000),
  idempotencyKey: optionalTrimmedString(120),
});

export const refundPaymentSchema = z.object({
  membershipId: z.string().uuid('Select a valid membership'),
  amount: z
    .number({ invalid_type_error: 'Amount must be a number' })
    .positive('Refund amount must be greater than zero')
    .max(10_000_000),
  paymentMethod: z.enum(PAYMENT_METHODS),
  transactionReference: optionalTrimmedString(120),
  notes: optionalTrimmedString(1000),
  idempotencyKey: optionalTrimmedString(120),
});

export const settlePendingPaymentSchema = z.object({
  transactionReference: optionalTrimmedString(120),
  notes: optionalTrimmedString(500),
});

export const paymentQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  memberId: z.string().uuid().optional(),
  membershipId: z.string().uuid().optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  type: z.enum(PAYMENT_TYPES).optional(),
  status: z.enum(PAYMENT_RECORD_STATUSES).optional(),
  fromDate: optionalCalendarDateSchema,
  toDate: optionalCalendarDateSchema,
  sortBy: z.enum(['paymentDate', 'amount', 'createdAt']).default('paymentDate'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type RecordPaymentInput = z.input<typeof recordPaymentSchema>;
export type RefundPaymentInput = z.input<typeof refundPaymentSchema>;
export type SettlePendingPaymentInput = z.input<typeof settlePendingPaymentSchema>;
export type PaymentQueryInput = z.infer<typeof paymentQuerySchema>;
