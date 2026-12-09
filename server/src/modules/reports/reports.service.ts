import { z } from 'zod';
import {
  dateToIsoCalendar,
  formatDateIN,
  getTodayInTimezone,
  optionalCalendarDateSchema,
  roundMoney,
  toNumberMoney,
  toUtcMidnightDate,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import { generateReportPdf } from '../../services/pdf.service.js';
import { buildCsv } from '../../utils/csv.js';
import { resolveReportWindow, zonedRangeToUtc } from '../../utils/timezoneRange.js';
import { reconcileGymMembershipStatuses } from '../memberships/memberships.domain.js';

export const reportQuerySchema = z.object({
  period: z.enum(['daily', 'weekly', 'monthly']).default('daily'),
  date: optionalCalendarDateSchema,
  fromDate: optionalCalendarDateSchema,
  toDate: optionalCalendarDateSchema,
});

export type ReportQueryInput = z.infer<typeof reportQuerySchema>;

export async function generateReportSummary(
  gymId: string,
  timezone: string,
  expiryThresholdDays: number,
  query: ReportQueryInput,
) {
  const { todayIso } = await reconcileGymMembershipStatuses(gymId, timezone, expiryThresholdDays);

  const window = resolveReportWindow(
    query.period,
    timezone,
    query.date,
    query.fromDate,
    query.toDate,
  );

  const periodUtc = zonedRangeToUtc(window.fromIso, window.toIso, timezone);
  const todayUtc = zonedRangeToUtc(todayIso, todayIso, timezone);

  const [
    gym,
    totalActiveMembers,
    newRegistrations,
    expiredMemberships,
    expiringSoon,
    todayPayments,
    periodPayments,
    openDues,
    newMembersList,
    expiringList,
  ] = await Promise.all([
    prisma.gym.findUniqueOrThrow({ where: { id: gymId } }),
    prisma.member.count({
      where: {
        gymId,
        isArchived: false,
        memberships: { some: { status: { in: ['ACTIVE', 'EXPIRING_SOON'] }, cancelledAt: null } },
      },
    }),
    prisma.member.count({
      where: {
        gymId,
        isArchived: false,
        joiningDate: {
          gte: toUtcMidnightDate(window.fromIso),
          lte: toUtcMidnightDate(window.toIso),
        },
      },
    }),
    prisma.membership.count({
      where: {
        gymId,
        member: { isArchived: false },
        status: 'EXPIRED',
        cancelledAt: null,
      },
    }),
    prisma.membership.count({
      where: {
        gymId,
        member: { isArchived: false },
        status: 'EXPIRING_SOON',
        cancelledAt: null,
      },
    }),
    prisma.payment.findMany({
      where: {
        gymId,
        status: 'COMPLETED',
        paymentDate: { gte: todayUtc.startUtc, lt: todayUtc.endExclusiveUtc },
      },
      select: { type: true, amount: true },
    }),
    prisma.payment.findMany({
      where: {
        gymId,
        status: 'COMPLETED',
        paymentDate: { gte: periodUtc.startUtc, lt: periodUtc.endExclusiveUtc },
      },
      include: {
        member: { select: { id: true, fullName: true, memberCode: true, phone: true } },
        membership: { select: { planNameSnapshot: true } },
      },
      orderBy: { paymentDate: 'desc' },
    }),
    prisma.membership.findMany({
      where: {
        gymId,
        cancelledAt: null,
        paymentStatus: { in: ['UNPAID', 'PARTIAL'] },
      },
      select: { finalAmount: true, paidAmount: true },
    }),
    prisma.member.findMany({
      where: {
        gymId,
        isArchived: false,
        joiningDate: {
          gte: toUtcMidnightDate(window.fromIso),
          lte: toUtcMidnightDate(window.toIso),
        },
      },
      select: { id: true, memberCode: true, fullName: true, phone: true, joiningDate: true },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
    prisma.membership.findMany({
      where: {
        gymId,
        member: { isArchived: false },
        status: 'EXPIRING_SOON',
        cancelledAt: null,
      },
      include: {
        member: { select: { id: true, memberCode: true, fullName: true, phone: true } },
      },
      orderBy: { expiryDate: 'asc' },
      take: 25,
    }),
  ]);

  let paymentsCollectedToday = 0;
  for (const p of todayPayments) {
    const amt = toNumberMoney(p.amount);
    paymentsCollectedToday = roundMoney(
      paymentsCollectedToday + (p.type === 'REFUND' ? -amt : amt),
    );
  }

  let totalCollections = 0;
  let totalRefunds = 0;
  const methodMap = new Map<string, { amount: number; count: number }>();

  for (const p of periodPayments) {
    const amt = toNumberMoney(p.amount);
    if (p.type === 'REFUND') {
      totalRefunds = roundMoney(totalRefunds + amt);
    } else {
      totalCollections = roundMoney(totalCollections + amt);
      const entry = methodMap.get(p.paymentMethod) ?? { amount: 0, count: 0 };
      entry.amount = roundMoney(entry.amount + amt);
      entry.count += 1;
      methodMap.set(p.paymentMethod, entry);
    }
  }

  const totalRevenue = roundMoney(totalCollections - totalRefunds);

  let pendingPaymentsAmount = 0;
  let pendingPaymentsCount = 0;
  for (const row of openDues) {
    const due = Math.max(
      0,
      roundMoney(toNumberMoney(row.finalAmount) - toNumberMoney(row.paidAmount)),
    );
    if (due > 0) {
      pendingPaymentsAmount = roundMoney(pendingPaymentsAmount + due);
      pendingPaymentsCount += 1;
    }
  }

  return {
    gymName: gym.name,
    currency: gym.currency,
    timezone: gym.timezone,
    period: query.period,
    title: window.label,
    fromIso: window.fromIso,
    toIso: window.toIso,
    todayIso,
    summary: {
      totalActiveMembers,
      newRegistrations,
      expiredMemberships,
      expiringSoon,
      paymentsCollectedToday,
      pendingPaymentsAmount,
      pendingPaymentsCount,
      totalCollections,
      totalRefunds,
      totalRevenue,
    },
    methodBreakdown: Array.from(methodMap.entries()).map(([method, v]) => ({
      method,
      amount: v.amount,
      count: v.count,
    })),
    transactions: periodPayments.map((p) => ({
      id: p.id,
      receiptNumber: p.receiptNumber,
      memberId: p.member.id,
      memberCode: p.member.memberCode,
      memberName: p.member.fullName,
      planName: p.membership.planNameSnapshot,
      type: p.type,
      method: p.paymentMethod,
      amount: toNumberMoney(p.amount),
      paymentDate: p.paymentDate,
      transactionReference: p.transactionReference,
    })),
    newMembersList: newMembersList.map((m) => ({
      ...m,
      joiningDate: dateToIsoCalendar(m.joiningDate),
    })),
    expiringList: expiringList.map((e) => ({
      id: e.id,
      memberId: e.member.id,
      memberCode: e.member.memberCode,
      memberName: e.member.fullName,
      phone: e.member.phone,
      planName: e.planNameSnapshot,
      expiryDate: dateToIsoCalendar(e.expiryDate),
    })),
  };
}

export async function exportReportCsv(
  gymId: string,
  timezone: string,
  expiryThresholdDays: number,
  query: ReportQueryInput,
) {
  const report = await generateReportSummary(gymId, timezone, expiryThresholdDays, query);
  const headers = [
    'Receipt No',
    'Date',
    'Member ID',
    'Member Name',
    'Plan',
    'Type',
    'Method',
    'Reference',
    `Amount (${report.currency})`,
  ];
  const rows = report.transactions.map((t) => [
    t.receiptNumber,
    formatDateIN(t.paymentDate),
    t.memberCode,
    t.memberName,
    t.planName,
    t.type,
    t.method,
    t.transactionReference ?? '',
    t.type === 'REFUND' ? -t.amount : t.amount,
  ]);

  return {
    filename: `gympulse-report-${report.period}-${getTodayInTimezone(timezone)}.csv`,
    csv: buildCsv(headers, rows),
  };
}

export async function exportReportPdf(
  gymId: string,
  timezone: string,
  expiryThresholdDays: number,
  query: ReportQueryInput,
) {
  const report = await generateReportSummary(gymId, timezone, expiryThresholdDays, query);
  const buffer = await generateReportPdf(report);
  return {
    filename: `gympulse-report-${report.period}-${getTodayInTimezone(timezone)}.pdf`,
    buffer,
  };
}
