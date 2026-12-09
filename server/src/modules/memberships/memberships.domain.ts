import type { Prisma } from '@prisma/client';
import {
  addDaysToCalendar,
  computeMembershipStatus,
  dateToIsoCalendar,
  diffCalendarDays,
  getTodayInTimezone,
  roundMoney,
  toNumberMoney,
} from '@fitledger/shared';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';

const RECONCILE_CACHE_TTL_MS = 60_000;
const RECONCILE_CACHE_MAX_SIZE = 1000;
const reconcileCache = new Map<string, { signature: string; checkedAtMs: number }>();

export function invalidateGymReconcileCache(gymId?: string | null): void {
  if (!gymId) return;
  reconcileCache.delete(gymId);
}

export async function reconcileGymMembershipStatuses(
  gymId: string,
  timeZone: string,
  expiryThresholdDays: number,
  tx?: Prisma.TransactionClient,
): Promise<{ todayIso: string; updatedCount: number }> {
  const db = tx ?? prisma;
  const todayIso = getTodayInTimezone(timeZone);
  const signature = `${todayIso}:${expiryThresholdDays}`;
  const nowMs = Date.now();

  if (!tx && !env.isTest) {
    const cached = reconcileCache.get(gymId);
    if (cached && cached.signature === signature && nowMs - cached.checkedAtMs < RECONCILE_CACHE_TTL_MS) {
      return { todayIso, updatedCount: 0 };
    }
  }

  const soonCutoffIso = addDaysToCalendar(todayIso, expiryThresholdDays);

  const updatedCount = await db.$executeRaw`
    UPDATE "Membership"
    SET
      "status" = (
        CASE
          WHEN "startDate" > ${todayIso}::date THEN 'UPCOMING'
          WHEN "expiryDate" < ${todayIso}::date THEN 'EXPIRED'
          WHEN "expiryDate" <= ${soonCutoffIso}::date THEN 'EXPIRING_SOON'
          ELSE 'ACTIVE'
        END
      )::"MembershipStatus",
      "updatedAt" = NOW()
    WHERE "gymId" = ${gymId}::uuid
      AND "cancelledAt" IS NULL
      AND "status"::text IS DISTINCT FROM (
        CASE
          WHEN "startDate" > ${todayIso}::date THEN 'UPCOMING'
          WHEN "expiryDate" < ${todayIso}::date THEN 'EXPIRED'
          WHEN "expiryDate" <= ${soonCutoffIso}::date THEN 'EXPIRING_SOON'
          ELSE 'ACTIVE'
        END
      )
  `;

  if (!tx && !env.isTest) {
    if (reconcileCache.size >= RECONCILE_CACHE_MAX_SIZE) {
      const oldestKey = reconcileCache.keys().next().value;
      if (oldestKey) reconcileCache.delete(oldestKey);
    }
    reconcileCache.set(gymId, { signature, checkedAtMs: nowMs });
  }

  return {
    todayIso,
    updatedCount: Number(updatedCount),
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
