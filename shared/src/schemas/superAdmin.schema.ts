import { z } from 'zod';
import {
  SUBSCRIPTION_STATUSES,
  SUBSCRIPTION_TIERS,
  USER_ROLES,
} from '../constants/domain.js';
import { passwordPolicySchema } from './auth.schema.js';
import {
  optionalEmail,
  optionalPhoneSchema,
  optionalTrimmedString,
  paginationQuerySchema,
  timezoneSchema,
} from './common.js';

export const gymFeatureFlagsSchema = z.object({
  members: z.boolean(),
  expiries: z.boolean(),
  plans: z.boolean(),
  payments: z.boolean(),
  reports: z.boolean(),
  whatsapp: z.boolean(),
  auditLogs: z.boolean(),
  dataExport: z.boolean(),
});

export const superAdminCreateGymSchema = z
  .object({
    ownerFullName: z.string().trim().min(2, 'Owner full name is required').max(120),
    ownerEmail: optionalEmail(),
    ownerPhone: optionalPhoneSchema,
    initialPassword: passwordPolicySchema,

    gymName: z.string().trim().min(2, 'Gym name is required').max(150),
    tagline: optionalTrimmedString(200),
    gymPhone: optionalPhoneSchema,
    gymEmail: optionalEmail(),
    addressLine1: optionalTrimmedString(200),
    city: optionalTrimmedString(100),
    state: optionalTrimmedString(100),
    postalCode: optionalTrimmedString(20),
    gstNumber: optionalTrimmedString(30),
    timezone: timezoneSchema,
    currency: z.enum(['INR', 'USD', 'AED', 'SGD', 'GBP']),
    expiryThresholdDays: z.number().int().min(1).max(60),
    subscriptionTier: z.enum(SUBSCRIPTION_TIERS),
    subscriptionStatus: z.enum(SUBSCRIPTION_STATUSES),
    enabledFeatures: gymFeatureFlagsSchema,
  })
  .refine((data) => Boolean(data.ownerEmail || data.ownerPhone), {
    message: 'Provide at least an authorized email or phone number for the owner',
    path: ['ownerEmail'],
  });

export const superAdminUpdateGymStatusSchema = z.object({
  isActive: z.boolean(),
});

export const superAdminUpdateGymFeaturesSchema = z.object({
  enabledFeatures: gymFeatureFlagsSchema.partial(),
  subscriptionTier: z.enum(SUBSCRIPTION_TIERS).optional(),
  subscriptionStatus: z.enum(SUBSCRIPTION_STATUSES).optional(),
});

export const superAdminAddGymUserSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    email: optionalEmail(),
    phone: optionalPhoneSchema,
    password: passwordPolicySchema,
    role: z.enum(USER_ROLES),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: 'Provide at least an email address or phone number',
    path: ['email'],
  });

export const superAdminUpdateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const superAdminResetUserPasswordSchema = z.object({
  newPassword: passwordPolicySchema,
});

export const superAdminGymQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  status: z.enum(['ALL', 'ACTIVE', 'DISABLED']).default('ALL'),
});

export const superAdminUserQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  status: z.enum(['ALL', 'ACTIVE', 'DISABLED']).default('ALL'),
});

export type SuperAdminCreateGymInput = z.input<typeof superAdminCreateGymSchema>;
export type SuperAdminUpdateGymFeaturesInput = z.input<typeof superAdminUpdateGymFeaturesSchema>;
export type SuperAdminAddGymUserInput = z.input<typeof superAdminAddGymUserSchema>;
export type SuperAdminResetUserPasswordInput = z.input<typeof superAdminResetUserPasswordSchema>;
export type SuperAdminGymQueryInput = z.infer<typeof superAdminGymQuerySchema>;
export type SuperAdminUserQueryInput = z.infer<typeof superAdminUserQuerySchema>;
