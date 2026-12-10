import { describe, expect, it } from 'vitest';
import {
  addDaysToCalendar,
  addMonthsToCalendar,
  approxDaysFromDuration,
  assignMembershipSchema,
  calculatePlanExpiryDate,
  changePasswordSchema,
  computeMembershipStatus,
  createMemberSchema,
  createPlanSchema,
  dateToIsoCalendar,
  diffCalendarDays,
  extendMembershipSchema,
  forgotPasswordSchema,
  formatCurrency,
  formatDateIN,
  formatDateTimeIN,
  formatDurationLabel,
  formatINR,
  formatPhoneDisplay,
  isValidIsoCalendarDate,
  isValidPhone,
  isValidTimezone,
  loginSchema,
  normalizeIndianPhone,
  parseCalendarDate,
  recordPaymentSchema,
  refundPaymentSchema,
  resetPasswordFormSchema,
  resetPasswordSchema,
  roundMoney,
  toNumberMoney,
  toUtcMidnightDate,
  updateWhatsAppConfigSchema,
  verifyResetOtpSchema,
} from '../index.js';

describe('@fitledger/shared comprehensive calendar, money, phone & schema unit tests', () => {
  describe('calendarDate utilities', () => {
    it('validates leap years and rejects invalid calendar dates', () => {
      expect(isValidIsoCalendarDate('2024-02-29')).toBe(true);
      expect(isValidIsoCalendarDate('2026-02-29')).toBe(false);
      expect(isValidIsoCalendarDate('2026-13-01')).toBe(false);
      expect(isValidIsoCalendarDate('2026-04-31')).toBe(false);
      expect(isValidIsoCalendarDate('09-12-2026')).toBe(false);
      expect(() => parseCalendarDate('2026-02-30')).toThrow('Invalid calendar date');
    });

    it('clamps end-of-month additions cleanly across leap and non-leap years', () => {
      expect(addMonthsToCalendar('2024-01-31', 1)).toBe('2024-02-29');
      expect(addMonthsToCalendar('2025-01-31', 1)).toBe('2025-02-28');
      expect(addMonthsToCalendar('2026-03-31', -1)).toBe('2026-02-28');
      expect(addDaysToCalendar('2026-03-01', -1)).toBe('2026-02-28');
    });

    it('calculates inclusive expiry dates and rejects non-positive/fractional durations', () => {
      expect(calculatePlanExpiryDate('2026-04-01', 1, 'DAYS')).toBe('2026-04-01');
      expect(calculatePlanExpiryDate('2026-04-01', 7, 'DAYS')).toBe('2026-04-07');
      expect(calculatePlanExpiryDate('2026-01-31', 1, 'MONTHS')).toBe('2026-02-27');
      expect(calculatePlanExpiryDate('2024-02-29', 1, 'YEARS')).toBe('2025-02-27');

      expect(() => calculatePlanExpiryDate('2026-04-01', 0, 'DAYS')).toThrow();
      expect(() => calculatePlanExpiryDate('2026-04-01', -3, 'MONTHS')).toThrow();
      expect(() => calculatePlanExpiryDate('2026-04-01', 1.5, 'MONTHS')).toThrow();
    });

    it('converts Date/ISO strings, diffs calendar days, and formats dates/durations', () => {
      const utc = toUtcMidnightDate('2026-08-15');
      expect(utc.toISOString()).toBe('2026-08-15T00:00:00.000Z');
      expect(dateToIsoCalendar(utc)).toBe('2026-08-15');
      expect(dateToIsoCalendar('2026-08-15T18:30:00.000Z')).toBe('2026-08-15');
      expect(() => dateToIsoCalendar('not-a-date')).toThrow('Invalid date string');

      expect(diffCalendarDays('2026-06-10', '2026-06-17')).toBe(7);
      expect(diffCalendarDays('2026-06-17', '2026-06-10')).toBe(-7);

      expect(formatDateIN(null)).toBe('—');
      expect(formatDateIN('2026-12-09')).toBe('09/12/2026');
      expect(formatDateTimeIN(undefined)).toBe('—');
      expect(formatDateTimeIN('invalid-dt')).toBe('—');
      expect(formatDateTimeIN('2026-12-09T09:30:00.000Z', 'Asia/Kolkata')).toContain('09/12/2026');

      expect(formatDurationLabel(1, 'MONTHS')).toBe('1 month');
      expect(formatDurationLabel(3, 'MONTHS')).toBe('3 months');
      expect(formatDurationLabel(1, 'YEARS')).toBe('1 year');
      expect(approxDaysFromDuration(15, 'DAYS')).toBe(15);
      expect(approxDaysFromDuration(3, 'MONTHS')).toBe(90);
      expect(approxDaysFromDuration(1, 'YEARS')).toBe(365);

      expect(isValidTimezone('Asia/Kolkata')).toBe(true);
      expect(isValidTimezone('Mars/Olympus')).toBe(false);
    });

    it('handles membership status threshold boundary of 0 days accurately', () => {
      expect(
        computeMembershipStatus({
          startDate: '2026-05-01',
          expiryDate: '2026-06-10',
          cancelledAt: null,
          todayIso: '2026-06-10',
          expiryThresholdDays: 0,
        }),
      ).toBe('EXPIRING_SOON');
      expect(
        computeMembershipStatus({
          startDate: '2026-05-01',
          expiryDate: '2026-06-11',
          cancelledAt: null,
          todayIso: '2026-06-10',
          expiryThresholdDays: 0,
        }),
      ).toBe('ACTIVE');
    });
  });

  describe('currency & phone utilities', () => {
    it('rounds and formats currency safely for numbers, numeric strings, and Prisma Decimal-like objects', () => {
      expect(roundMoney(100.005)).toBe(100.01);
      expect(toNumberMoney(250)).toBe(250);
      expect(toNumberMoney('1499.995')).toBe(1500);
      expect(toNumberMoney('abc')).toBe(0);
      expect(toNumberMoney({ toString: () => '750.5' })).toBe(750.5);
      expect(toNumberMoney(null)).toBe(0);

      expect(formatINR(1500)).toContain('1,500');
      expect(formatCurrency(1500, 'INR', { showDecimals: false })).not.toContain('.00');
      expect(formatCurrency(1500.5, 'INR')).toContain('1,500.50');
      expect(formatCurrency(1500.5, 'INR', { showDecimals: true })).toContain('1,500.50');
    });

    it('normalizes Indian & international phone numbers and validates boundaries', () => {
      expect(normalizeIndianPhone('9876543210')).toBe('+919876543210');
      expect(normalizeIndianPhone('098765-43210')).toBe('+919876543210');
      expect(normalizeIndianPhone('91 98765 43210')).toBe('+919876543210');
      expect(normalizeIndianPhone('+91 (98765) 43210')).toBe('+919876543210');
      expect(normalizeIndianPhone('+14155550199')).toBe('+14155550199');
      expect(normalizeIndianPhone('5876543210')).toBe('5876543210'); // Indian numbers must start 6-9

      expect(isValidPhone('9876543210')).toBe(true);
      expect(isValidPhone('+14155550199')).toBe(true);
      expect(isValidPhone('12345')).toBe(false);
      expect(isValidPhone('5876543210')).toBe(false);

      expect(formatPhoneDisplay(null)).toBe('—');
      expect(formatPhoneDisplay('9876543210')).toBe('+91 98765 43210');
      expect(formatPhoneDisplay('+14155550199')).toBe('+14155550199');
    });
  });

  describe('Zod schema validation boundaries', () => {
    it('enforces auth, OTP, and password confirmation schemas', () => {
      expect(loginSchema.safeParse({ identifier: 'ab', password: 'x' }).success).toBe(false);
      expect(forgotPasswordSchema.safeParse({ email: '  OWNER@GYM.IN ' })).toMatchObject({
        success: true,
        data: { email: 'owner@gym.in' },
      });

      expect(verifyResetOtpSchema.safeParse({ email: 'a@b.in', otp: '12345' }).success).toBe(false);
      expect(verifyResetOtpSchema.safeParse({ email: 'a@b.in', otp: '12ab56' }).success).toBe(false);
      expect(verifyResetOtpSchema.safeParse({ email: 'a@b.in', otp: '048219' }).success).toBe(true);

      expect(
        resetPasswordSchema.safeParse({ verificationToken: 'short', newPassword: 'Password1' }).success,
      ).toBe(false);
      expect(
        resetPasswordFormSchema.safeParse({
          newPassword: 'Password1',
          confirmPassword: 'Password2',
        }).success,
      ).toBe(false);
      expect(
        resetPasswordFormSchema.safeParse({
          newPassword: 'Password1',
          confirmPassword: 'Password1',
        }).success,
      ).toBe(true);

      expect(
        changePasswordSchema.safeParse({ currentPassword: 'old', newPassword: 'onlyletters' }).success,
      ).toBe(false);
    });

    it('enforces member, plan, membership, payment, and whatsapp validation rules', () => {
      expect(
        createMemberSchema.safeParse({
          fullName: 'Aarav',
          phone: '9876543210',
          email: '',
          joiningDate: '2026-04-01',
        }).success,
      ).toBe(true);
      expect(
        createMemberSchema.safeParse({
          fullName: 'A',
          phone: '1234',
        }).success,
      ).toBe(false);

      expect(
        createPlanSchema.safeParse({
          name: 'Pro',
          durationValue: 0,
          durationUnit: 'MONTHS',
          price: -1,
        }).success,
      ).toBe(false);

      expect(
        assignMembershipSchema.safeParse({
          memberId: 'not-a-uuid',
          planId: '550e8400-e29b-41d4-a716-446655440001',
          startDate: '2026-04-10',
          discountAmount: -5,
        }).success,
      ).toBe(false);

      expect(extendMembershipSchema.safeParse({ extraDays: 0 }).success).toBe(false);
      expect(extendMembershipSchema.safeParse({ extraDays: 1.5 }).success).toBe(false);
      expect(extendMembershipSchema.safeParse({ extraDays: 10 }).success).toBe(true);

      expect(
        recordPaymentSchema.safeParse({
          membershipId: '550e8400-e29b-41d4-a716-446655440001',
          amount: 0,
          paymentMethod: 'CASH',
        }).success,
      ).toBe(false);

      expect(
        refundPaymentSchema.safeParse({
          membershipId: '550e8400-e29b-41d4-a716-446655440001',
          amount: -10,
          paymentMethod: 'UPI',
        }).success,
      ).toBe(false);

      expect(
        updateWhatsAppConfigSchema.safeParse({
          isEnabled: false,
          apiVersion: '21.0',
          reminderTemplateName: 'expiry_alert',
          reminderTemplateLanguage: 'en',
          dailyReportTemplateName: 'daily_summary',
          reminderDaysBefore: [0, 61],
          reminderSendHour: 25,
          ownerReportEnabled: false,
          ownerReportHour: 20,
        }).success,
      ).toBe(false);
    });
  });
});
