import type { Prisma } from '@prisma/client';
import {
  addDaysToCalendar,
  calculatePlanExpiryDate,
  dateToIsoCalendar,
  formatDurationLabel,
  getTodayInTimezone,
  roundMoney,
  toNumberMoney,
  toUtcMidnightDate,
  type AssignMembershipInput,
  type CancelMembershipInput,
  type ExtendMembershipInput,
  type MembershipQueryInput,
  type RenewMembershipInput,
  type UpgradeMembershipInput,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { buildPaginationMeta } from '../../utils/response.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { appendPaymentLedgerTx } from '../payments/paymentLedger.js';
import {
  formatMembershipView,
  invalidateGymReconcileCache,
  reconcileGymMembershipStatuses,
} from './memberships.domain.js';

interface GymRuntime {
  gymId: string;
  userId: string;
  timezone: string;
  expiryThresholdDays: number;
}

function validateInitialPayment(
  finalAmount: number,
  initialPaymentAmount?: number,
  initialPaymentMethod?: string,
) {
  if (!initialPaymentAmount || initialPaymentAmount <= 0) return 0;
  const amount = roundMoney(initialPaymentAmount);
  if (amount > finalAmount + 0.001) {
    throw new BadRequestError('Initial payment cannot exceed final membership amount');
  }
  if (!initialPaymentMethod) {
    throw new BadRequestError('Select a payment method for the initial payment');
  }
  return amount;
}

export async function listMemberships(
  gymId: string,
  timezone: string,
  expiryThresholdDays: number,
  query: MembershipQueryInput,
) {
  const { todayIso } = await reconcileGymMembershipStatuses(gymId, timezone, expiryThresholdDays);

  const effectiveStatus = query.status ?? (query.tab !== 'ALL' ? query.tab : undefined);

  const where: Prisma.MembershipWhereInput = {
    gymId,
    member: { isArchived: false },
    ...(effectiveStatus ? { status: effectiveStatus } : {}),
    ...(query.planId ? { planId: query.planId } : {}),
    ...(query.paymentStatus !== 'ALL' ? { paymentStatus: query.paymentStatus } : {}),
    ...(query.search
      ? {
          member: {
            isArchived: false,
            OR: [
              { fullName: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search, mode: 'insensitive' } },
              { memberCode: { contains: query.search, mode: 'insensitive' } },
            ],
          },
        }
      : {}),
  };

  const orderBy: Prisma.MembershipOrderByWithRelationInput =
    query.sortBy === 'memberName'
      ? { member: { fullName: query.sortOrder } }
      : { [query.sortBy]: query.sortOrder };

  const skip = (query.page - 1) * query.pageSize;

  const [total, items, counts] = await Promise.all([
    prisma.membership.count({ where }),
    prisma.membership.findMany({
      where,
      include: {
        member: {
          select: {
            id: true,
            memberCode: true,
            fullName: true,
            phone: true,
            whatsappOptIn: true,
            whatsappOptedOut: true,
          },
        },
        plan: {
          select: { id: true, name: true, durationValue: true, durationUnit: true },
        },
      },
      orderBy,
      skip,
      take: query.pageSize,
    }),
    prisma.membership.groupBy({
      by: ['status'],
      where: { gymId, member: { isArchived: false } },
      _count: { _all: true },
    }),
  ]);

  const tabCounts = {
    EXPIRING_SOON: 0,
    EXPIRED: 0,
    ACTIVE: 0,
    UPCOMING: 0,
    CANCELLED: 0,
  };
  for (const row of counts) {
    tabCounts[row.status] = row._count._all;
  }

  return {
    items: items.map((m) => ({
      ...formatMembershipView(m, todayIso, expiryThresholdDays),
      member: m.member,
      plan: m.plan,
    })),
    tabCounts,
    meta: buildPaginationMeta(query.page, query.pageSize, total),
  };
}

export async function assignMembership(ctx: GymRuntime, input: AssignMembershipInput) {
  const todayIso = getTodayInTimezone(ctx.timezone);
  await reconcileGymMembershipStatuses(ctx.gymId, ctx.timezone, ctx.expiryThresholdDays);

  const [member, plan] = await Promise.all([
    prisma.member.findFirst({
      where: { id: input.memberId, gymId: ctx.gymId, isArchived: false },
    }),
    prisma.membershipPlan.findFirst({
      where: { id: input.planId, gymId: ctx.gymId },
    }),
  ]);

  if (!member) {
    throw new NotFoundError('Active member not found');
  }
  if (!plan || plan.status !== 'ACTIVE') {
    throw new BadRequestError('Selected membership plan is not active');
  }

  const existingOpen = await prisma.membership.findFirst({
    where: {
      gymId: ctx.gymId,
      memberId: member.id,
      cancelledAt: null,
      status: { in: ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'] },
    },
    select: { id: true, planNameSnapshot: true, expiryDate: true },
  });

  if (existingOpen) {
    throw new ConflictError(
      `Member already has an active/upcoming "${existingOpen.planNameSnapshot}" membership. Use Renew, Extend, or Upgrade instead.`,
    );
  }

  const expiryIso =
    input.expiryDate ||
    calculatePlanExpiryDate(input.startDate, plan.durationValue, plan.durationUnit);

  if (expiryIso < input.startDate) {
    throw new BadRequestError('Expiry date must be on or after the start date');
  }

  const totalAmount = toNumberMoney(plan.price);
  const discountAmount = roundMoney(input.discountAmount ?? 0);
  if (discountAmount > totalAmount) {
    throw new BadRequestError('Discount cannot exceed the plan price');
  }
  const finalAmount = roundMoney(totalAmount - discountAmount);
  const initialPayment = validateInitialPayment(
    finalAmount,
    input.initialPaymentAmount,
    input.initialPaymentMethod,
  );

  const created = await prisma.$transaction(async (tx) => {
    const startDt = toUtcMidnightDate(input.startDate);
    const expiryDt = toUtcMidnightDate(expiryIso);

    const status =
      input.startDate > todayIso
        ? 'UPCOMING'
        : expiryIso < todayIso
          ? 'EXPIRED'
          : addDaysToCalendar(todayIso, ctx.expiryThresholdDays) >= expiryIso
            ? 'EXPIRING_SOON'
            : 'ACTIVE';

    const membership = await tx.membership.create({
      data: {
        gymId: ctx.gymId,
        memberId: member.id,
        planId: plan.id,
        planNameSnapshot: plan.name,
        durationLabelSnapshot: formatDurationLabel(plan.durationValue, plan.durationUnit),
        startDate: startDt,
        expiryDate: expiryDt,
        totalAmount,
        discountAmount,
        finalAmount,
        paidAmount: 0,
        paymentStatus: 'UNPAID',
        status,
        actionType: 'INITIAL',
        notes: input.notes ?? null,
        createdByUserId: ctx.userId,
      },
    });

    if (initialPayment > 0 && input.initialPaymentMethod) {
      await appendPaymentLedgerTx(tx, {
        gymId: ctx.gymId,
        membershipId: membership.id,
        type: 'PAYMENT',
        amount: initialPayment,
        paymentMethod: input.initialPaymentMethod,
        transactionReference: input.transactionReference ?? null,
        notes: 'Initial payment on membership assignment',
        recordedByUserId: ctx.userId,
      });
    }

    await recordAuditLog({
      gymId: ctx.gymId,
      actorUserId: ctx.userId,
      action: 'MEMBERSHIP_ASSIGNED',
      entityType: 'Membership',
      entityId: membership.id,
      metadata: {
        memberId: member.id,
        memberCode: member.memberCode,
        planName: plan.name,
        startDate: input.startDate,
        expiryDate: expiryIso,
        finalAmount,
        initialPayment,
      },
      tx,
    });

    return tx.membership.findUniqueOrThrow({
      where: { id: membership.id },
      include: { member: true, plan: true },
    });
  });

  invalidateGymReconcileCache(ctx.gymId);
  return formatMembershipView(created, todayIso, ctx.expiryThresholdDays);
}

export async function renewMembership(
  ctx: GymRuntime,
  membershipId: string,
  input: RenewMembershipInput,
) {
  const todayIso = getTodayInTimezone(ctx.timezone);

  const [previous, plan] = await Promise.all([
    prisma.membership.findFirst({
      where: { id: membershipId, gymId: ctx.gymId },
      include: { member: true },
    }),
    prisma.membershipPlan.findFirst({
      where: { id: input.planId, gymId: ctx.gymId },
    }),
  ]);

  if (!previous) {
    throw new NotFoundError('Membership not found');
  }
  if (previous.member.isArchived) {
    throw new BadRequestError('Cannot renew membership for an archived member');
  }
  if (!plan || plan.status !== 'ACTIVE') {
    throw new BadRequestError('Selected membership plan is not active');
  }

  const alreadyHasNext = await prisma.membership.findFirst({
    where: {
      gymId: ctx.gymId,
      previousMembershipId: previous.id,
      cancelledAt: null,
    },
    select: { id: true },
  });
  if (alreadyHasNext) {
    throw new ConflictError('A renewal or upgrade has already been recorded from this membership');
  }

  const prevExpiryIso = dateToIsoCalendar(previous.expiryDate);
  const dayAfterPrev = addDaysToCalendar(prevExpiryIso, 1);
  const defaultStartIso = dayAfterPrev > todayIso ? dayAfterPrev : todayIso;
  const startDateIso = input.startDate || defaultStartIso;
  const expiryDateIso =
    input.expiryDate ||
    calculatePlanExpiryDate(startDateIso, plan.durationValue, plan.durationUnit);

  if (expiryDateIso < startDateIso) {
    throw new BadRequestError('Expiry date must be on or after the start date');
  }

  const overlappingUpcoming = await prisma.membership.findFirst({
    where: {
      gymId: ctx.gymId,
      memberId: previous.memberId,
      id: { not: previous.id },
      cancelledAt: null,
      status: { in: ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'] },
      expiryDate: { gte: toUtcMidnightDate(startDateIso) },
      startDate: { lte: toUtcMidnightDate(expiryDateIso) },
    },
    select: { id: true },
  });

  if (overlappingUpcoming) {
    throw new ConflictError(
      'Member already has another overlapping active or upcoming membership in these dates',
    );
  }

  const totalAmount = toNumberMoney(plan.price);
  const discountAmount = roundMoney(input.discountAmount ?? 0);
  if (discountAmount > totalAmount) {
    throw new BadRequestError('Discount cannot exceed the plan price');
  }
  const finalAmount = roundMoney(totalAmount - discountAmount);
  const initialPayment = validateInitialPayment(
    finalAmount,
    input.initialPaymentAmount,
    input.initialPaymentMethod,
  );

  const renewed = await prisma.$transaction(async (tx) => {
    const status =
      startDateIso > todayIso
        ? 'UPCOMING'
        : expiryDateIso < todayIso
          ? 'EXPIRED'
          : addDaysToCalendar(todayIso, ctx.expiryThresholdDays) >= expiryDateIso
            ? 'EXPIRING_SOON'
            : 'ACTIVE';

    const created = await tx.membership.create({
      data: {
        gymId: ctx.gymId,
        memberId: previous.memberId,
        planId: plan.id,
        planNameSnapshot: plan.name,
        durationLabelSnapshot: formatDurationLabel(plan.durationValue, plan.durationUnit),
        startDate: toUtcMidnightDate(startDateIso),
        expiryDate: toUtcMidnightDate(expiryDateIso),
        totalAmount,
        discountAmount,
        finalAmount,
        paidAmount: 0,
        paymentStatus: 'UNPAID',
        status,
        actionType: 'RENEWAL',
        previousMembershipId: previous.id,
        notes: input.notes ?? null,
        createdByUserId: ctx.userId,
      },
    });

    if (initialPayment > 0 && input.initialPaymentMethod) {
      await appendPaymentLedgerTx(tx, {
        gymId: ctx.gymId,
        membershipId: created.id,
        type: 'PAYMENT',
        amount: initialPayment,
        paymentMethod: input.initialPaymentMethod,
        transactionReference: input.transactionReference ?? null,
        notes: 'Initial payment on membership renewal',
        recordedByUserId: ctx.userId,
      });
    }

    await recordAuditLog({
      gymId: ctx.gymId,
      actorUserId: ctx.userId,
      action: 'MEMBERSHIP_RENEWED',
      entityType: 'Membership',
      entityId: created.id,
      metadata: {
        previousMembershipId: previous.id,
        memberId: previous.memberId,
        planName: plan.name,
        startDate: startDateIso,
        expiryDate: expiryDateIso,
        finalAmount,
      },
      tx,
    });

    return tx.membership.findUniqueOrThrow({
      where: { id: created.id },
      include: { member: true, plan: true },
    });
  });

  invalidateGymReconcileCache(ctx.gymId);
  return formatMembershipView(renewed, todayIso, ctx.expiryThresholdDays);
}

export async function extendMembership(
  ctx: GymRuntime,
  membershipId: string,
  input: ExtendMembershipInput,
) {
  const todayIso = getTodayInTimezone(ctx.timezone);
  const existing = await prisma.membership.findFirst({
    where: { id: membershipId, gymId: ctx.gymId },
  });
  if (!existing) {
    throw new NotFoundError('Membership not found');
  }
  if (existing.cancelledAt) {
    throw new BadRequestError('Cannot extend a cancelled membership');
  }

  const currentExpiryIso = dateToIsoCalendar(existing.expiryDate);
  const baseDateIso = currentExpiryIso >= todayIso ? currentExpiryIso : todayIso;
  const newExpiryIso = addDaysToCalendar(baseDateIso, input.extraDays);
  const startIso = dateToIsoCalendar(existing.startDate);

  const nextStatus =
    startIso > todayIso
      ? 'UPCOMING'
      : addDaysToCalendar(todayIso, ctx.expiryThresholdDays) >= newExpiryIso
        ? 'EXPIRING_SOON'
        : 'ACTIVE';

  const updated = await prisma.$transaction(async (tx) => {
    const noteSuffix = input.notes ? `\n[Extended +${input.extraDays}d]: ${input.notes}` : `\n[Extended +${input.extraDays}d]`;
    const row = await tx.membership.update({
      where: { id: existing.id },
      data: {
        expiryDate: toUtcMidnightDate(newExpiryIso),
        status: nextStatus,
        notes: `${existing.notes ?? ''}${noteSuffix}`.trim(),
      },
      include: { member: true, plan: true },
    });

    await recordAuditLog({
      gymId: ctx.gymId,
      actorUserId: ctx.userId,
      action: 'MEMBERSHIP_EXTENDED',
      entityType: 'Membership',
      entityId: row.id,
      metadata: {
        previousExpiryDate: currentExpiryIso,
        newExpiryDate: newExpiryIso,
        extraDays: input.extraDays,
      },
      tx,
    });

    return row;
  });

  invalidateGymReconcileCache(ctx.gymId);
  return formatMembershipView(updated, todayIso, ctx.expiryThresholdDays);
}

export async function upgradeMembership(
  ctx: GymRuntime,
  membershipId: string,
  input: UpgradeMembershipInput,
) {
  const todayIso = getTodayInTimezone(ctx.timezone);
  const [current, newPlan] = await Promise.all([
    prisma.membership.findFirst({
      where: { id: membershipId, gymId: ctx.gymId },
      include: { member: true },
    }),
    prisma.membershipPlan.findFirst({
      where: { id: input.newPlanId, gymId: ctx.gymId },
    }),
  ]);

  if (!current) {
    throw new NotFoundError('Membership not found');
  }
  if (current.cancelledAt) {
    throw new BadRequestError('Cannot upgrade a cancelled membership');
  }
  if (!newPlan || newPlan.status !== 'ACTIVE') {
    throw new BadRequestError('Selected target plan is not active');
  }

  const startDateIso = input.startDate || todayIso;
  const expiryDateIso =
    input.expiryDate ||
    calculatePlanExpiryDate(startDateIso, newPlan.durationValue, newPlan.durationUnit);

  if (expiryDateIso < startDateIso) {
    throw new BadRequestError('Expiry date must be on or after the start date');
  }

  const totalAmount = toNumberMoney(newPlan.price);
  const discountAmount = roundMoney(input.discountAmount ?? 0);
  if (discountAmount > totalAmount) {
    throw new BadRequestError('Discount cannot exceed plan price');
  }
  const finalAmount = roundMoney(totalAmount - discountAmount);
  const initialPayment = validateInitialPayment(
    finalAmount,
    input.initialPaymentAmount,
    input.initialPaymentMethod,
  );

  const upgraded = await prisma.$transaction(async (tx) => {
    await tx.membership.update({
      where: { id: current.id },
      data: {
        cancelledAt: new Date(),
        cancellationReason: `Upgraded to ${newPlan.name}`,
        status: 'CANCELLED',
      },
    });

    const status =
      startDateIso > todayIso
        ? 'UPCOMING'
        : expiryDateIso < todayIso
          ? 'EXPIRED'
          : addDaysToCalendar(todayIso, ctx.expiryThresholdDays) >= expiryDateIso
            ? 'EXPIRING_SOON'
            : 'ACTIVE';

    const created = await tx.membership.create({
      data: {
        gymId: ctx.gymId,
        memberId: current.memberId,
        planId: newPlan.id,
        planNameSnapshot: newPlan.name,
        durationLabelSnapshot: formatDurationLabel(newPlan.durationValue, newPlan.durationUnit),
        startDate: toUtcMidnightDate(startDateIso),
        expiryDate: toUtcMidnightDate(expiryDateIso),
        totalAmount,
        discountAmount,
        finalAmount,
        paidAmount: 0,
        paymentStatus: 'UNPAID',
        status,
        actionType: 'UPGRADE',
        previousMembershipId: current.id,
        notes: input.notes ?? null,
        createdByUserId: ctx.userId,
      },
    });

    if (initialPayment > 0 && input.initialPaymentMethod) {
      await appendPaymentLedgerTx(tx, {
        gymId: ctx.gymId,
        membershipId: created.id,
        type: 'PAYMENT',
        amount: initialPayment,
        paymentMethod: input.initialPaymentMethod,
        transactionReference: input.transactionReference ?? null,
        notes: 'Initial payment on plan upgrade',
        recordedByUserId: ctx.userId,
      });
    }

    await recordAuditLog({
      gymId: ctx.gymId,
      actorUserId: ctx.userId,
      action: 'MEMBERSHIP_UPGRADED',
      entityType: 'Membership',
      entityId: created.id,
      metadata: {
        previousMembershipId: current.id,
        fromPlan: current.planNameSnapshot,
        toPlan: newPlan.name,
        finalAmount,
      },
      tx,
    });

    return tx.membership.findUniqueOrThrow({
      where: { id: created.id },
      include: { member: true, plan: true },
    });
  });

  invalidateGymReconcileCache(ctx.gymId);
  return formatMembershipView(upgraded, todayIso, ctx.expiryThresholdDays);
}

export async function cancelMembership(
  ctx: GymRuntime,
  membershipId: string,
  input: CancelMembershipInput,
) {
  const existing = await prisma.membership.findFirst({
    where: { id: membershipId, gymId: ctx.gymId },
  });
  if (!existing) {
    throw new NotFoundError('Membership not found');
  }
  if (existing.cancelledAt) {
    throw new BadRequestError('Membership is already cancelled');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.membership.update({
      where: { id: existing.id },
      data: {
        cancelledAt: new Date(),
        cancellationReason: input.reason ?? null,
        status: 'CANCELLED',
      },
    });

    await recordAuditLog({
      gymId: ctx.gymId,
      actorUserId: ctx.userId,
      action: 'MEMBERSHIP_CANCELLED',
      entityType: 'Membership',
      entityId: row.id,
      metadata: { reason: input.reason ?? null },
      tx,
    });

    return row;
  });

  invalidateGymReconcileCache(ctx.gymId);
  return formatMembershipView(
    updated,
    getTodayInTimezone(ctx.timezone),
    ctx.expiryThresholdDays,
  );
}
