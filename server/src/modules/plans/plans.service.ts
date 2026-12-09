import type { PlanStatus } from '@prisma/client';
import {
  approxDaysFromDuration,
  formatDurationLabel,
  toNumberMoney,
  type CreatePlanInput,
  type UpdatePlanInput,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { recordAuditLog } from '../audit/audit.service.js';

export async function listPlans(gymId: string, status?: PlanStatus) {
  const plans = await prisma.membershipPlan.findMany({
    where: {
      gymId,
      ...(status ? { status } : {}),
    },
    include: {
      _count: {
        select: {
          memberships: {
            where: { status: { in: ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'] } },
          },
        },
      },
    },
    orderBy: [{ status: 'asc' }, { durationDaysApprox: 'asc' }, { price: 'asc' }],
  });

  return plans.map((plan) => ({
    id: plan.id,
    name: plan.name,
    durationValue: plan.durationValue,
    durationUnit: plan.durationUnit,
    durationLabel: formatDurationLabel(plan.durationValue, plan.durationUnit),
    durationDaysApprox: plan.durationDaysApprox,
    price: toNumberMoney(plan.price),
    description: plan.description,
    status: plan.status,
    activeMembershipsCount: plan._count.memberships,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  }));
}

export async function createPlan(gymId: string, actorUserId: string, input: CreatePlanInput) {
  const normalizedName = input.name.trim();
  const duplicate = await prisma.membershipPlan.findFirst({
    where: { gymId, name: { equals: normalizedName, mode: 'insensitive' } },
    select: { id: true },
  });
  if (duplicate) {
    throw new ConflictError(`A plan named "${normalizedName}" already exists`);
  }

  const plan = await prisma.$transaction(async (tx) => {
    const created = await tx.membershipPlan.create({
      data: {
        gymId,
        name: normalizedName,
        durationValue: input.durationValue,
        durationUnit: input.durationUnit,
        durationDaysApprox: approxDaysFromDuration(input.durationValue, input.durationUnit),
        price: input.price,
        description: input.description ?? null,
        status: input.status ?? 'ACTIVE',
      },
    });

    await recordAuditLog({
      gymId,
      actorUserId,
      action: 'PLAN_CREATED',
      entityType: 'MembershipPlan',
      entityId: created.id,
      metadata: { name: created.name, price: input.price },
      tx,
    });

    return created;
  });

  return {
    ...plan,
    price: toNumberMoney(plan.price),
    durationLabel: formatDurationLabel(plan.durationValue, plan.durationUnit),
    activeMembershipsCount: 0,
  };
}

export async function updatePlan(
  gymId: string,
  planId: string,
  actorUserId: string,
  input: UpdatePlanInput,
) {
  const existing = await prisma.membershipPlan.findFirst({
    where: { id: planId, gymId },
  });
  if (!existing) {
    throw new NotFoundError('Membership plan not found');
  }

  if (input.name) {
    const duplicate = await prisma.membershipPlan.findFirst({
      where: {
        gymId,
        id: { not: planId },
        name: { equals: input.name.trim(), mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictError(`A plan named "${input.name.trim()}" already exists`);
    }
  }

  const nextDurationValue = input.durationValue ?? existing.durationValue;
  const nextDurationUnit = input.durationUnit ?? existing.durationUnit;

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.membershipPlan.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.durationValue !== undefined ? { durationValue: input.durationValue } : {}),
        ...(input.durationUnit !== undefined ? { durationUnit: input.durationUnit } : {}),
        durationDaysApprox: approxDaysFromDuration(nextDurationValue, nextDurationUnit),
        ...(input.price !== undefined ? { price: input.price } : {}),
        ...(input.description !== undefined ? { description: input.description ?? null } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

    await recordAuditLog({
      gymId,
      actorUserId,
      action: 'PLAN_UPDATED',
      entityType: 'MembershipPlan',
      entityId: row.id,
      metadata: { name: row.name, status: row.status },
      tx,
    });

    return row;
  });

  return {
    ...updated,
    price: toNumberMoney(updated.price),
    durationLabel: formatDurationLabel(updated.durationValue, updated.durationUnit),
  };
}

export async function deletePlan(gymId: string, planId: string, actorUserId: string) {
  const existing = await prisma.membershipPlan.findFirst({
    where: { id: planId, gymId },
    include: { _count: { select: { memberships: true } } },
  });
  if (!existing) {
    throw new NotFoundError('Membership plan not found');
  }

  if (existing._count.memberships > 0) {
    throw new ConflictError(
      'This plan has existing memberships. Deactivate it instead so historical records remain intact.',
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.membershipPlan.delete({ where: { id: existing.id } });
    await recordAuditLog({
      gymId,
      actorUserId,
      action: 'PLAN_DELETED',
      entityType: 'MembershipPlan',
      entityId: existing.id,
      metadata: { name: existing.name },
      tx,
    });
  });

  return { deleted: true };
}
