import { z } from 'zod';
import { isValidIsoCalendarDate, isValidTimezone } from '../utils/calendarDate.js';
import { isValidPhone } from '../utils/phone.js';

export const optionalTrimmedString = (maxLength = 500) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .transform((v) => (!v ? undefined : v));

export const optionalEmail = () =>
  z
    .union([
      z.literal(''),
      z.string().trim().toLowerCase().email('Enter a valid email address').max(255),
    ])
    .optional()
    .transform((v) => (!v ? undefined : v));

export const phoneSchema = z
  .string()
  .trim()
  .min(10, 'Enter a valid phone number')
  .max(20)
  .refine((val) => isValidPhone(val), {
    message: 'Enter a valid Indian mobile number or international number with country code',
  });

export const optionalPhoneSchema = z
  .string()
  .trim()
  .max(20)
  .refine((v) => v === '' || isValidPhone(v), {
    message: 'Enter a valid Indian mobile number or international number with country code',
  })
  .optional()
  .transform((v) => (!v ? undefined : v));

export const calendarDateSchema = z
  .string()
  .trim()
  .refine((val) => isValidIsoCalendarDate(val), {
    message: 'Enter a valid date (YYYY-MM-DD)',
  });

export const optionalCalendarDateSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || isValidIsoCalendarDate(v), {
    message: 'Enter a valid date (YYYY-MM-DD)',
  })
  .optional()
  .transform((v) => (!v ? undefined : v));

export const timezoneSchema = z
  .string()
  .trim()
  .refine((val) => isValidTimezone(val), {
    message: 'Enter a valid IANA timezone (e.g. Asia/Kolkata)',
  });

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
