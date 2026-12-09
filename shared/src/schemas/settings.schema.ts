import { z } from 'zod';
import {
  optionalEmail,
  optionalPhoneSchema,
  optionalTrimmedString,
  timezoneSchema,
} from './common.js';

export const updateGymProfileSchema = z.object({
  name: z.string().trim().min(2, 'Gym name is required').max(150),
  tagline: optionalTrimmedString(200),
  phone: optionalPhoneSchema,
  email: optionalEmail(),
  addressLine1: optionalTrimmedString(200),
  addressLine2: optionalTrimmedString(200),
  city: optionalTrimmedString(100),
  state: optionalTrimmedString(100),
  postalCode: optionalTrimmedString(20),
  gstNumber: optionalTrimmedString(30),
  timezone: timezoneSchema,
  currency: z.enum(['INR', 'USD', 'AED', 'SGD', 'GBP']),
  expiryThresholdDays: z.number().int().min(1).max(60),
});

export const updateUserProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  phone: optionalPhoneSchema,
});

export const updateNotificationPreferencesSchema = z.object({
  expiryAlertsInApp: z.boolean(),
  paymentAlertsInApp: z.boolean(),
  dailySummaryEmail: z.boolean(),
  dailySummaryWhatsApp: z.boolean(),
  reminderScheduleDays: z.array(z.number().int().min(0).max(60)).min(1).max(5),
});

export type UpdateGymProfileInput = z.input<typeof updateGymProfileSchema>;
export type UpdateUserProfileInput = z.input<typeof updateUserProfileSchema>;
export type UpdateNotificationPreferencesInput = z.input<typeof updateNotificationPreferencesSchema>;
