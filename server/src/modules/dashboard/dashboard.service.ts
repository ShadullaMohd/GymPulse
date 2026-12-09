import { z } from 'zod';
import {
  addDaysToCalendar,
  dateToIsoCalendar,
  diffCalendarDays,
  formatDateIN,
  getTodayInTimezone,
  optionalCalendarDateSchema,
  roundMoney,
  toNumberMoney,
  toUtcMidnightDate,
  type DateFilterPreset,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import {
  resolveDatePresetRange,
  utcToZonedCalendarDate,
  zonedRangeToUtc,
} from '../../utils/timezoneRange.js';
import {
  formatMembershipView,
  reconcileGymMembershipStatuses,
} from '../memberships/memberships.domain.js';

export const dashboardQuerySchema = z.object({
  preset: z
    .enum(['today', 'last_7_days', 'this_month', 'last_month', 'custom'])
    .default('this_month'),
  fromDate: optionalCalendarDateSchema,
  toDate: optionalCalendarDateSchema,
});

export type DashboardQueryInput = z.infer<typeof dashboardQuerySchema>;

export async function getDashboardSummary(
  gymId: string,
  timezone: string,
  expiryThresholdDays: number,
  query: DashboardQueryInput,
) {
  const { todayIso } = await reconcileGymMembershipStatuses(gymId, timezone, expiryThresholdDays);

  const { fromIso, toIso } = resolveDatePresetRange(
    query.preset as DateFilterPreset,
    timezone,
    query.fromDate,
    query.toDate,
  );
  const { startUtc, endExclusiveUtc } = zonedRangeToUtc(fromIso, toIso, timezone);

  const monthStartIso = `${todayIso.slice(0, 7)}-01`;
  const monthBounds = zonedRangeToUtc(monthStartIso, todayIso, timezone);

  const [
    totalMembers,
    activeMembers,
    expiringSoonCount,
    expiredMembersCount,
    upcomingCount,
    noPlanCount,
    openDuesMemberships,
    monthPayments,
    periodPayments,
    recentRegistrations,
    upcomingExpirationsRaw,
    recentActivities,
    planCountsRaw,
  ] = await Promise.all([
    prisma.member.count({ where: { gymId, isArchived: false } }),
    prisma.member.count({
      where: {
        gymId,
        isArchived: false,
        memberships: { some: { status: { in: ['ACTIVE', 'EXPIRING_SOON'] }, cancelledAt: null } },
      },
    }),
    prisma.membership.count({
      where: { gymId, member: { isArchived: false }, status: 'EXPIRING_SOON', cancelledAt: null },
    }),
    prisma.member.count({
      where: {
        gymId,
        isArchived: false,
        AND: [
          { memberships: { some: { status: 'EXPIRED', cancelledAt: null } } },
          {
            memberships: {
              none: { status: { in: ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'] }, cancelledAt: null },
            },
          },
        ],
      },
    }),
    prisma.membership.count({
      where: { gymId, member: { isArchived: false }, status: 'UPCOMING', cancelledAt: null },
    }),
    prisma.member.count({
      where: { gymId, isArchived: false, memberships: { none: { cancelledAt: null } } },
    }),
    prisma.membership.findMany({
      where: {
        gymId,
        cancelledAt: null,
        paymentStatus: { in: ['UNPAID', 'PARTIAL'] },
      },
      include: {
        member: { select: { id: true, memberCode: true, fullName: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.payment.findMany({
      where: {
        gymId,
        status: 'COMPLETED',
        paymentDate: { gte: monthBounds.startUtc, lt: monthBounds.endExclusiveUtc },
      },
      select: { type: true, amount: true },
    }),
    prisma.payment.findMany({
      where: {
        gymId,
        status: 'COMPLETED',
        paymentDate: { gte: startUtc, lt: endExclusiveUtc },
      },
      select: { type: true, amount: true, paymentDate: true, paymentMethod: true },
      orderBy: { paymentDate: 'asc' },
    }),
    prisma.member.findMany({
      where: { gymId, isArchived: false },
      include: {
        memberships: { orderBy: [{ expiryDate: 'desc' }], take: 1 },
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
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
      take: 6,
    }),
    prisma.auditLog.findMany({
      where: { gymId },
      include: { actorUser: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
    prisma.membership.groupBy({
      by: ['planNameSnapshot'],
      where: {
        gymId,
        member: { isArchived: false },
        cancelledAt: null,
        status: { in: ['ACTIVE', 'EXPIRING_SOON'] },
      },
      _count: { _all: true },
    }),
  ]);

  let monthlyRevenue = 0;
  for (const p of monthPayments) {
    const amt = toNumberMoney(p.amount);
    monthlyRevenue = roundMoney(monthlyRevenue + (p.type === 'REFUND' ? -amt : amt));
  }

  let periodRevenue = 0;
  const dailyBuckets = new Map<string, { revenue: number; collections: number; refunds: number }>();
  const spanDays = Math.min(90, Math.max(0, diffCalendarDays(fromIso, toIso)));
  for (let i = 0; i <= spanDays; i++) {
    const dayIso = addDaysToCalendar(fromIso, i);
    dailyBuckets.set(dayIso, { revenue: 0, collections: 0, refunds: 0 });
  }

  const methodTotals: Record<string, number> = {};
  for (const p of periodPayments) {
    const amt = toNumberMoney(p.amount);
    const signed = p.type === 'REFUND' ? -amt : amt;
    periodRevenue = roundMoney(periodRevenue + signed);

    if (p.type === 'PAYMENT') {
      methodTotals[p.paymentMethod] = roundMoney((methodTotals[p.paymentMethod] ?? 0) + amt);
    }

    const dayIso = utcToZonedCalendarDate(p.paymentDate, timezone);
    const bucket = dailyBuckets.get(dayIso) ?? { revenue: 0, collections: 0, refunds: 0 };
    bucket.revenue = roundMoney(bucket.revenue + signed);
    if (p.type === 'REFUND') {
      bucket.refunds = roundMoney(bucket.refunds + amt);
    } else {
      bucket.collections = roundMoney(bucket.collections + amt);
    }
    dailyBuckets.set(dayIso, bucket);
  }

  const pendingPaymentsList = openDuesMemberships
    .map((m) => {
      const finalAmount = toNumberMoney(m.finalAmount);
      const paidAmount = toNumberMoney(m.paidAmount);
      const due = Math.max(0, roundMoney(finalAmount - paidAmount));
      return {
        membershipId: m.id,
        memberId: m.memberId,
        memberName: m.member.fullName,
        memberCode: m.member.memberCode,
        phone: m.member.phone,
        planName: m.planNameSnapshot,
        finalAmount,
        paidAmount,
        outstandingBalance: due,
        paymentStatus: m.paymentStatus,
      };
    })
    .filter((m) => m.outstandingBalance > 0);

  const pendingPaymentsAmount = pendingPaymentsList.reduce(
    (sum, item) => roundMoney(sum + item.outstandingBalance),
    0,
  );

  // Membership distribution strictly per active/non-archived member category
  const activeOnlyCount = Math.max(0, activeMembers - expiringSoonCount);

  return {
    dateRange: {
      preset: query.preset,
      fromIso,
      toIso,
      todayIso: getTodayInTimezone(timezone),
    },
    kpis: {
      totalMembers,
      activeMembers,
      expiringSoon: expiringSoonCount,
      expiredMembers: expiredMembersCount,
      pendingPaymentsAmount,
      pendingPaymentsCount: pendingPaymentsList.length,
      monthlyRevenue,
      periodRevenue,
    },
    membershipOverview: {
      statusBreakdown: [
        { name: 'Active', key: 'ACTIVE', count: activeOnlyCount },
        { name: 'Expiring Soon', key: 'EXPIRING_SOON', count: expiringSoonCount },
        { name: 'Expired', key: 'EXPIRED', count: expiredMembersCount },
        { name: 'Upcoming', key: 'UPCOMING', count: upcomingCount },
        { name: 'No Plan', key: 'NO_PLAN', count: noPlanCount },
      ],
      planBreakdown: planCountsRaw.map((p) => ({
        planName: p.planNameSnapshot,
        count: p._count._all,
      })),
    },
    revenueAnalytics: {
      series: Array.from(dailyBuckets.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dateIso, val]) => ({
          date: dateIso,
          label: formatDateIN(dateIso).slice(0, 5),
          revenue: val.revenue,
          collections: val.collections,
          refunds: val.refunds,
        })),
      byMethod: Object.entries(methodTotals).map(([method, amount]) => ({
        method,
        amount,
      })),
    },
    recentRegistrations: recentRegistrations.map((m) => ({
      id: m.id,
      memberCode: m.memberCode,
      fullName: m.fullName,
      phone: m.phone,
      joiningDate: dateToIsoCalendar(m.joiningDate),
      currentPlan: m.memberships[0]?.planNameSnapshot ?? null,
      status: m.memberships[0]
        ? formatMembershipView(m.memberships[0], todayIso, expiryThresholdDays).status
        : 'NO_PLAN',
    })),
    upcomingExpirations: upcomingExpirationsRaw.map((m) => ({
      ...formatMembershipView(m, todayIso, expiryThresholdDays),
      member: m.member,
    })),
    pendingPayments: pendingPaymentsList.slice(0, 6),
    recentActivities: recentActivities.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      actorName: a.actorUser?.fullName ?? 'System',
      createdAt: a.createdAt,
      metadata: a.metadata,
    })),
  };
}

export async function getPeriodRegistrationsCount(
  gymId: string,
  fromIso: string,
  toIso: string,
) {
  return prisma.member.count({
    where: {
      gymId,
      isArchived: false,
      joiningDate: {
        gte: toUtcMidnightDate(fromIso),
        lte: toUtcMidnightDate(toIso),
      },
    },
  });
}
