import fs from 'node:fs/promises';
import path from 'node:path';
import {
  normalizeIndianPhone,
  type UpdateGymProfileInput,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import { invalidateAuthGymCache } from '../../middleware/auth.js';
import { NotFoundError } from '../../utils/errors.js';
import { formatGymSummary } from '../auth/auth.service.js';
import { recordAuditLog } from '../audit/audit.service.js';
import {
  invalidateGymReconcileCache,
  reconcileGymMembershipStatuses,
} from '../memberships/memberships.domain.js';

export async function getCurrentGym(gymId: string) {
  const gym = await prisma.gym.findUnique({ where: { id: gymId } });
  if (!gym) throw new NotFoundError('Gym not found');
  return formatGymSummary(gym);
}

export async function updateCurrentGym(
  gymId: string,
  actorUserId: string,
  input: UpdateGymProfileInput,
) {
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.gym.update({
      where: { id: gymId },
      data: {
        name: input.name.trim(),
        tagline: input.tagline ?? null,
        phone: input.phone ? normalizeIndianPhone(input.phone) : null,
        email: input.email ?? null,
        addressLine1: input.addressLine1 ?? null,
        addressLine2: input.addressLine2 ?? null,
        city: input.city ?? null,
        state: input.state ?? null,
        postalCode: input.postalCode ?? null,
        gstNumber: input.gstNumber ?? null,
        timezone: input.timezone,
        currency: input.currency,
        expiryThresholdDays: input.expiryThresholdDays,
      },
    });

    await reconcileGymMembershipStatuses(gymId, row.timezone, row.expiryThresholdDays, tx);

    await recordAuditLog({
      gymId,
      actorUserId,
      action: 'GYM_SETTINGS_UPDATED',
      entityType: 'Gym',
      entityId: row.id,
      metadata: {
        name: row.name,
        timezone: row.timezone,
        currency: row.currency,
        expiryThresholdDays: row.expiryThresholdDays,
      },
      tx,
    });

    return row;
  });

  invalidateAuthGymCache(gymId);
  invalidateGymReconcileCache(gymId);
  return formatGymSummary(updated);
}

export async function setGymLogo(
  gymId: string,
  actorUserId: string,
  logoUrl: string,
  uploadsRoot: string,
) {
  const existing = await prisma.gym.findUnique({
    where: { id: gymId },
    select: { id: true, logoUrl: true },
  });
  if (!existing) throw new NotFoundError('Gym not found');

  const updated = await prisma.gym.update({
    where: { id: gymId },
    data: { logoUrl },
  });

  if (existing.logoUrl?.startsWith('/uploads/logos/')) {
    const oldFilename = path.basename(existing.logoUrl);
    await fs.unlink(path.join(uploadsRoot, 'logos', oldFilename)).catch(() => undefined);
  }

  await recordAuditLog({
    gymId,
    actorUserId,
    action: 'GYM_LOGO_UPDATED',
    entityType: 'Gym',
    entityId: gymId,
  });

  invalidateAuthGymCache(gymId);
  return formatGymSummary(updated);
}

export async function exportFullGymData(gymId: string, actorUserId: string) {
  const [gym, plans, members, memberships, payments, whatsappLogs] = await Promise.all([
    prisma.gym.findUniqueOrThrow({ where: { id: gymId } }),
    prisma.membershipPlan.findMany({ where: { gymId }, orderBy: { createdAt: 'asc' } }),
    prisma.member.findMany({ where: { gymId }, orderBy: { createdAt: 'asc' } }),
    prisma.membership.findMany({ where: { gymId }, orderBy: { createdAt: 'asc' } }),
    prisma.payment.findMany({ where: { gymId }, orderBy: { createdAt: 'asc' } }),
    prisma.whatsAppMessageLog.findMany({
      where: { gymId },
      select: {
        id: true,
        memberId: true,
        membershipId: true,
        recipientPhone: true,
        messageType: true,
        templateName: true,
        status: true,
        sentAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 2000,
    }),
  ]);

  await recordAuditLog({
    gymId,
    actorUserId,
    action: 'GYM_DATA_EXPORTED',
    entityType: 'Gym',
    entityId: gymId,
    metadata: {
      membersCount: members.length,
      membershipsCount: memberships.length,
      paymentsCount: payments.length,
    },
  });

  return {
    exportedAt: new Date().toISOString(),
    gym: formatGymSummary(gym),
    plans,
    members,
    memberships,
    payments,
    whatsappLogs,
  };
}
