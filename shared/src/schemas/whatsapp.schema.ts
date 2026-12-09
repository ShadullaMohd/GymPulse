import { z } from 'zod';
import {
  WHATSAPP_DELIVERY_STATUSES,
  WHATSAPP_MESSAGE_TYPES,
  WHATSAPP_PROVIDERS,
} from '../constants/domain.js';
import { optionalPhoneSchema, optionalTrimmedString, paginationQuerySchema } from './common.js';

export const updateWhatsAppConfigSchema = z.object({
  provider: z.enum(WHATSAPP_PROVIDERS).optional(),
  isEnabled: z.boolean(),
  phoneNumberId: optionalTrimmedString(100),
  businessAccountId: optionalTrimmedString(100),
  accessToken: optionalTrimmedString(1000),
  clearAccessToken: z.boolean().optional(),
  apiVersion: z.string().trim().regex(/^v\d+\.\d+$/, 'Use Meta API format like v21.0'),
  reminderTemplateName: z.string().trim().min(1).max(120),
  reminderTemplateLanguage: z.string().trim().min(2).max(20),
  dailyReportTemplateName: z.string().trim().min(1).max(120),
  reminderDaysBefore: z
    .array(z.number().int().min(0).max(60))
    .min(1, 'Select at least one reminder timing')
    .max(5),
  reminderSendHour: z.number().int().min(0).max(23),
  ownerReportEnabled: z.boolean(),
  ownerWhatsAppNumber: optionalPhoneSchema,
  ownerReportHour: z.number().int().min(0).max(23),
});

export const sendManualReminderSchema = z.object({
  membershipId: z.string().uuid('Valid membership ID required'),
});

export const whatsappLogsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(WHATSAPP_DELIVERY_STATUSES).optional(),
  messageType: z.enum(WHATSAPP_MESSAGE_TYPES).optional(),
  search: z.string().trim().optional(),
});

export type UpdateWhatsAppConfigInput = z.input<typeof updateWhatsAppConfigSchema>;
export type SendManualReminderInput = z.input<typeof sendManualReminderSchema>;
export type WhatsAppLogsQueryInput = z.infer<typeof whatsappLogsQuerySchema>;
