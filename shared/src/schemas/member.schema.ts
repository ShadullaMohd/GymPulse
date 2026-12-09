import { z } from 'zod';
import { GENDER_OPTIONS } from '../constants/domain.js';
import {
  calendarDateSchema,
  optionalCalendarDateSchema,
  optionalEmail,
  optionalPhoneSchema,
  optionalTrimmedString,
  paginationQuerySchema,
  phoneSchema,
} from './common.js';

export const createMemberSchema = z.object({
  fullName: z.string().trim().min(2, 'Member name is required').max(120),
  phone: phoneSchema,
  email: optionalEmail(),
  gender: z.union([z.literal(''), z.enum(GENDER_OPTIONS)]).optional().transform((v) => (v ? v : undefined)),
  dateOfBirth: optionalCalendarDateSchema,
  address: optionalTrimmedString(300),
  emergencyContactName: optionalTrimmedString(120),
  emergencyContactPhone: optionalPhoneSchema,
  joiningDate: calendarDateSchema,
  profilePhotoUrl: optionalTrimmedString(500),
  notes: optionalTrimmedString(2000),
  whatsappOptIn: z.boolean().optional(),
});

export const updateMemberSchema = createMemberSchema.partial().extend({
  whatsappOptedOut: z.boolean().optional(),
});

export const memberQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  status: z
    .enum(['ALL', 'ACTIVE', 'EXPIRING_SOON', 'EXPIRED', 'UPCOMING', 'NO_PLAN', 'ARCHIVED'])
    .default('ALL'),
  paymentStatus: z.enum(['ALL', 'PAID', 'PARTIAL', 'UNPAID']).default('ALL'),
  sortBy: z.enum(['createdAt', 'fullName', 'joiningDate', 'memberCode']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  includeArchived: z.coerce.boolean().default(false),
});

export type CreateMemberInput = z.input<typeof createMemberSchema>;
export type CreateMemberPayload = z.output<typeof createMemberSchema>;
export type UpdateMemberInput = z.input<typeof updateMemberSchema>;
export type MemberQueryInput = z.infer<typeof memberQuerySchema>;
