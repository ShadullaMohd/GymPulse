import { z } from 'zod';
import { MEMBERSHIP_STATUSES, PAYMENT_METHODS } from '../constants/domain.js';
import {
  calendarDateSchema,
  optionalCalendarDateSchema,
  optionalTrimmedString,
  paginationQuerySchema,
} from './common.js';

const initialPaymentFields = {
  initialPaymentAmount: z.number().min(0).max(10_000_000).optional(),
  initialPaymentMethod: z.enum(PAYMENT_METHODS).optional(),
  transactionReference: optionalTrimmedString(120),
};

export const assignMembershipSchema = z.object({
  memberId: z.string().uuid('Select a valid member'),
  planId: z.string().uuid('Select a valid plan'),
  startDate: calendarDateSchema,
  expiryDate: optionalCalendarDateSchema,
  discountAmount: z.number().min(0, 'Discount cannot be negative').max(10_000_000).optional(),
  notes: optionalTrimmedString(1000),
  ...initialPaymentFields,
});

export const renewMembershipSchema = z.object({
  planId: z.string().uuid('Select a valid plan'),
  startDate: optionalCalendarDateSchema,
  expiryDate: optionalCalendarDateSchema,
  discountAmount: z.number().min(0, 'Discount cannot be negative').max(10_000_000).optional(),
  notes: optionalTrimmedString(1000),
  ...initialPaymentFields,
});

export const extendMembershipSchema = z.object({
  extraDays: z
    .number({ invalid_type_error: 'Extra days must be a number' })
    .int('Must be whole days')
    .min(1, 'Extend by at least 1 day')
    .max(365),
  notes: optionalTrimmedString(1000),
});

export const upgradeMembershipSchema = z.object({
  newPlanId: z.string().uuid('Select a valid plan'),
  startDate: optionalCalendarDateSchema,
  expiryDate: optionalCalendarDateSchema,
  discountAmount: z.number().min(0, 'Discount cannot be negative').max(10_000_000).optional(),
  notes: optionalTrimmedString(1000),
  ...initialPaymentFields,
});

export const cancelMembershipSchema = z.object({
  reason: optionalTrimmedString(500),
});

export const membershipQuerySchema = paginationQuerySchema.extend({
  tab: z.enum(['ALL', 'EXPIRING_SOON', 'EXPIRED', 'ACTIVE', 'UPCOMING', 'CANCELLED']).default('ALL'),
  search: z.string().trim().optional(),
  planId: z.string().uuid().optional(),
  paymentStatus: z.enum(['ALL', 'UNPAID', 'PARTIAL', 'PAID', 'REFUNDED']).default('ALL'),
  status: z.enum(MEMBERSHIP_STATUSES).optional(),
  sortBy: z.enum(['expiryDate', 'startDate', 'createdAt', 'memberName']).default('expiryDate'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
});

export type AssignMembershipInput = z.input<typeof assignMembershipSchema>;
export type RenewMembershipInput = z.input<typeof renewMembershipSchema>;
export type ExtendMembershipInput = z.input<typeof extendMembershipSchema>;
export type UpgradeMembershipInput = z.input<typeof upgradeMembershipSchema>;
export type CancelMembershipInput = z.input<typeof cancelMembershipSchema>;
export type MembershipQueryInput = z.infer<typeof membershipQuerySchema>;
