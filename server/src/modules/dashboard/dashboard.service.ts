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
    kpiRows,
    openDuesTop,
    monthPaymentAgg,
    periodMethodAgg,
    periodDailyRows,
    recentRegistrations,
    upcomingExpirationsRaw,
    recentActivities,
    planCountsRaw,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        total_members: number;
        active_members: number;
        expiring_soon_count: number;
        expired_members_count: number;
        upcoming_count: number;
        no_plan_count: number;
        pending_payments_amount: number;
        pending_payments_count: number;
      }>
    >`
      SELECT
        (SELECT COUNT(*)::int FROM "Member" m WHERE m."gymId" = ${gymId}::uuid AND m."isArchived" = false) AS total_members,
        (SELECT COUNT(DISTINCT ms."memberId")::int FROM "Membership" ms
          INNER JOIN "Member" m ON m."id" = ms."memberId"
          WHERE ms."gymId" = ${gymId}::uuid AND m."isArchived" = false AND ms."cancelledAt" IS NULL
            AND ms."status" IN ('ACTIVE', 'EXPIRING_SOON')) AS active_members,
        (SELECT COUNT(*)::int FROM "Membership" ms
          INNER JOIN "Member" m ON m."id" = ms."memberId"
          WHERE ms."gymId" = ${gymId}::uuid AND m."isArchived" = false AND ms."cancelledAt" IS NULL
            AND ms."status" = 'EXPIRING_SOON') AS expiring_soon_count,
        (SELECT COUNT(*)::int FROM "Member" m
          WHERE m."gymId" = ${gymId}::uuid AND m."isArchived" = false
            AND EXISTS (SELECT 1 FROM "Membership" ms WHERE ms."memberId" = m."id" AND ms."cancelledAt" IS NULL AND ms."status" = 'EXPIRED')
            AND NOT EXISTS (SELECT 1 FROM "Membership" ms WHERE ms."memberId" = m."id" AND ms."cancelledAt" IS NULL AND ms."status" IN ('ACTIVE', 'EXPIRING_SOON', 'UPCOMING'))
        ) AS expired_members_count,
        (SELECT COUNT(*)::int FROM "Membership" ms
          INNER JOIN "Member" m ON m."id" = ms."memberId"
          WHERE ms."gymId" = ${gymId}::uuid AND m."isArchived" = false AND ms."cancelledAt" IS NULL
            AND ms."status" = 'UPCOMING') AS upcoming_count,
        (SELECT COUNT(*)::int FROM "Member" m
          WHERE m."gymId" = ${gymId}::uuid AND m."isArchived" = false
            AND NOT EXISTS (SELECT 1 FROM "Membership" ms WHERE ms."memberId" = m."id" AND ms."cancelledAt" IS NULL)
        ) AS no_plan_count,
        (SELECT COALESCE(SUM(GREATEST(ms."finalAmount" - ms."paidAmount", 0)), 0)::float8 FROM "Membership" ms
          WHERE ms."gymId" = ${gymId}::uuid AND ms."cancelledAt" IS NULL
            AND ms."paymentStatus" IN ('UNPAID', 'PARTIAL') AND (ms."finalAmount" - ms."paidAmount") > 0) AS pending_payments_amount,
        (SELECT COUNT(*)::int FROM "Membership" ms
          WHERE ms."gymId" = ${gymId}::uuid AND ms."cancelledAt" IS NULL
            AND ms."paymentStatus" IN ('UNPAID', 'PARTIAL') AND (ms."finalAmount" - ms."paidAmount") > 0) AS pending_payments_count
    `,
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
      take: 12,
    }),
    prisma.payment.groupBy({
      by: ['type'],
      where: {
        gymId,
        status: 'COMPLETED',
        paymentDate: { gte: monthBounds.startUtc, lt: monthBounds.endExclusiveUtc },
      },
      _sum: { amount: true },
    }),
    prisma.payment.groupBy({
      by: ['paymentMethod', 'type'],
      where: {
        gymId,
        status: 'COMPLETED',
        paymentDate: { gte: startUtc, lt: endExclusiveUtc },
      },
      _sum: { amount: true },
    }),
    prisma.$queryRaw<Array<{ day_iso: string; type: string; total_amount: number }>>`
      SELECT
        TO_CHAR((("paymentDate" AT TIME ZONE 'UTC') AT TIME ZONE ${timezone})::date, 'YYYY-MM-DD') AS day_iso,
        "type"::text AS type,
        COALESCE(SUM("amount"), 0)::float8 AS total_amount
      FROM "Payment"
      WHERE "gymId" = ${gymId}::uuid
        AND "status" = 'COMPLETED'
        AND "paymentDate" >= ${startUtc}
        AND "paymentDate" < ${endExclusiveUtc}
      GROUP BY 1, 2
      ORDER BY 1 ASC
    `,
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

  const kpi = kpiRows[0] ?? {
    total_members: 0,
    active_members: 0,
    expiring_soon_count: 0,
    expired_members_count: 0,
    upcoming_count: 0,
    no_plan_count: 0,
    pending_payments_amount: 0,
    pending_payments_count: 0,
  };

  const totalMembers = Number(kpi.total_members);
  const activeMembers = Number(kpi.active_members);
  const expiringSoonCount = Number(kpi.expiring_soon_count);
  const expiredMembersCount = Number(kpi.expired_members_count);
  const upcomingCount = Number(kpi.upcoming_count);
  const noPlanCount = Number(kpi.no_plan_count);
  const pendingPaymentsAmount = roundMoney(Number(kpi.pending_payments_amount));
  const pendingPaymentsCount = Number(kpi.pending_payments_count);

  let monthlyRevenue = 0;
  for (const row of monthPaymentAgg) {
    const amt = toNumberMoney(row._sum.amount);
    monthlyRevenue = roundMoney(monthlyRevenue + (row.type === 'REFUND' ? -amt : amt));
  }

  let periodRevenue = 0;
  const dailyBuckets = new Map<string, { revenue: number; collections: number; refunds: number }>();
  const spanDays = Math.min(90, Math.max(0, diffCalendarDays(fromIso, toIso)));
  for (let i = 0; i <= spanDays; i++) {
    const dayIso = addDaysToCalendar(fromIso, i);
    dailyBuckets.set(dayIso, { revenue: 0, collections: 0, refunds: 0 });
  }

  const methodTotals: Record<string, number> = {};
  for (const row of periodMethodAgg) {
    const amt = toNumberMoney(row._sum.amount);
    if (row.type === 'PAYMENT' && amt > 0) {
      methodTotals[row.paymentMethod] = roundMoney((methodTotals[row.paymentMethod] ?? 0) + amt);
    }
  }

  for (const row of periodDailyRows) {
    const amt = roundMoney(Number(row.total_amount));
    const signed = row.type === 'REFUND' ? -amt : amt;
    periodRevenue = roundMoney(periodRevenue + signed);

    const bucket = dailyBuckets.get(row.day_iso) ?? { revenue: 0, collections: 0, refunds: 0 };
    bucket.revenue = roundMoney(bucket.revenue + signed);
    if (row.type === 'REFUND') {
      bucket.refunds = roundMoney(bucket.refunds + amt);
    } else {
      bucket.collections = roundMoney(bucket.collections + amt);
    }
    dailyBuckets.set(row.day_iso, bucket);
  }

  const pendingPaymentsList = openDuesTop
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
    .filter((m) => m.outstandingBalance > 0)
    .slice(0, 6);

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
      pendingPaymentsCount,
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
    pendingPayments: pendingPaymentsList,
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
