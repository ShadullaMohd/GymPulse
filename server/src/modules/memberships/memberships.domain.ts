import type { Prisma } from '@prisma/client';
import {
  addDaysToCalendar,
  computeMembershipStatus,
  dateToIsoCalendar,
  diffCalendarDays,
  getTodayInTimezone,
  roundMoney,
  toNumberMoney,
  toUtcMidnightDate,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';

export async function reconcileGymMembershipStatuses(
  gymId: string,
  timeZone: string,
  expiryThresholdDays: number,
  tx?: Prisma.TransactionClient,
): Promise<{ todayIso: string; updatedCount: number }> {
  const db = tx ?? prisma;
  const todayIso = getTodayInTimezone(timeZone);
  const soonCutoffIso = addDaysToCalendar(todayIso, expiryThresholdDays);

  const todayDate = toUtcMidnightDate(todayIso);
  const soonCutoffDate = toUtcMidnightDate(soonCutoffIso);

  const [r1, r2, r3, r4] = await Promise.all([
    db.membership.updateMany({
      where: {
        gymId,
        cancelledAt: null,
        startDate: { gt: todayDate },
        status: { not: 'UPCOMING' },
      },
      data: { status: 'UPCOMING' },
    }),
    db.membership.updateMany({
      where: {
        gymId,
        cancelledAt: null,
        expiryDate: { lt: todayDate },
        status: { not: 'EXPIRED' },
      },
      data: { status: 'EXPIRED' },
    }),
    db.membership.updateMany({
      where: {
        gymId,
        cancelledAt: null,
        startDate: { lte: todayDate },
        expiryDate: { gte: todayDate, lte: soonCutoffDate },
        status: { not: 'EXPIRING_SOON' },
      },
      data: { status: 'EXPIRING_SOON' },
    }),
    db.membership.updateMany({
      where: {
        gymId,
        cancelledAt: null,
        startDate: { lte: todayDate },
        expiryDate: { gt: soonCutoffDate },
        status: { not: 'ACTIVE' },
      },
      data: { status: 'ACTIVE' },
    }),
  ]);

  return {
    todayIso,
    updatedCount: r1.count + r2.count + r3.count + r4.count,
  };
}

export function formatMembershipView<
  T extends {
    id: string;
    memberId: string;
    planId: string;
    planNameSnapshot: string;
    durationLabelSnapshot: string;
    startDate: Date;
    expiryDate: Date;
    totalAmount: unknown;
    discountAmount: unknown;
    finalAmount: unknown;
    paidAmount: unknown;
    paymentStatus: string;
    actionType: string;
    previousMembershipId: string | null;
    notes: string | null;
    cancelledAt: Date | null;
    cancellationReason: string | null;
    createdAt: Date;
  },
>(membership: T, todayIso: string, expiryThresholdDays: number) {
  const startDateIso = dateToIsoCalendar(membership.startDate);
  const expiryDateIso = dateToIsoCalendar(membership.expiryDate);
  const status = computeMembershipStatus({
    startDate: startDateIso,
    expiryDate: expiryDateIso,
    cancelledAt: membership.cancelledAt,
    todayIso,
    expiryThresholdDays,
  });

  const totalAmount = toNumberMoney(membership.totalAmount);
  const discountAmount = toNumberMoney(membership.discountAmount);
  const finalAmount = toNumberMoney(membership.finalAmount);
  const paidAmount = toNumberMoney(membership.paidAmount);
  const outstandingBalance = Math.max(0, roundMoney(finalAmount - paidAmount));
  const daysRemaining = diffCalendarDays(todayIso, expiryDateIso);

  return {
    ...membership,
    startDate: startDateIso,
    expiryDate: expiryDateIso,
    status,
    daysRemaining,
    totalAmount,
    discountAmount,
    finalAmount,
    paidAmount,
    outstandingBalance,
  };
}
