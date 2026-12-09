import { describe, expect, it } from 'vitest';
import {
  addDaysToCalendar,
  calculatePlanExpiryDate,
  computeMembershipStatus,
  formatDateIN,
  formatINR,
  formatPhoneDisplay,
  normalizeIndianPhone,
} from '../index.js';

describe('@fitledger/shared domain utilities', () => {
  it('computes inclusive plan expiry dates accurately across month boundaries', () => {
    expect(calculatePlanExpiryDate('2026-04-01', 1, 'MONTHS')).toBe('2026-04-30');
    expect(calculatePlanExpiryDate('2026-01-31', 1, 'MONTHS')).toBe('2026-02-27');
    expect(calculatePlanExpiryDate('2026-04-01', 30, 'DAYS')).toBe('2026-04-30');
    expect(calculatePlanExpiryDate('2026-04-01', 1, 'YEARS')).toBe('2027-03-31');
  });

  it('computes membership statuses with configurable expiry threshold', () => {
    const todayIso = '2026-06-10';
    expect(
      computeMembershipStatus({
        startDate: '2026-06-15',
        expiryDate: '2026-07-14',
        cancelledAt: null,
        todayIso,
        expiryThresholdDays: 7,
      }),
    ).toBe('UPCOMING');

    expect(
      computeMembershipStatus({
        startDate: '2026-05-01',
        expiryDate: '2026-06-18',
        cancelledAt: null,
        todayIso,
        expiryThresholdDays: 7,
      }),
    ).toBe('ACTIVE');

    expect(
      computeMembershipStatus({
        startDate: '2026-05-01',
        expiryDate: '2026-06-17',
        cancelledAt: null,
        todayIso,
        expiryThresholdDays: 7,
      }),
    ).toBe('EXPIRING_SOON');

    expect(
      computeMembershipStatus({
        startDate: '2026-05-01',
        expiryDate: '2026-06-10',
        cancelledAt: null,
        todayIso,
        expiryThresholdDays: 7,
      }),
    ).toBe('EXPIRING_SOON');

    expect(
      computeMembershipStatus({
        startDate: '2026-05-01',
        expiryDate: '2026-06-09',
        cancelledAt: null,
        todayIso,
        expiryThresholdDays: 7,
      }),
    ).toBe('EXPIRED');

    expect(
      computeMembershipStatus({
        startDate: '2026-05-01',
        expiryDate: '2026-06-30',
        cancelledAt: new Date(),
        todayIso,
        expiryThresholdDays: 7,
      }),
    ).toBe('CANCELLED');
  });

  it('formats INR, DD/MM/YYYY dates, and Indian phone numbers', () => {
    expect(formatINR(125000)).toContain('1,25,000');
    expect(formatDateIN('2026-04-09')).toBe('09/04/2026');
    expect(normalizeIndianPhone('98765 43210')).toBe('+919876543210');
    expect(normalizeIndianPhone('09876543210')).toBe('+919876543210');
    expect(formatPhoneDisplay('+919876543210')).toBe('+91 98765 43210');
    expect(addDaysToCalendar('2026-12-31', 1)).toBe('2027-01-01');
  });
});
