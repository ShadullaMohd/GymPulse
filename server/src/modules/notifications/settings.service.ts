import {
  normalizeIndianPhone,
  type ChangePasswordInput,
  type UpdateNotificationPreferencesInput,
  type UpdateUserProfileInput,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import { invalidateAuthUserCache } from '../../middleware/auth.js';
import { hashPassword, verifyPassword } from '../../utils/crypto.js';
import { BadRequestError, UnauthorizedError } from '../../utils/errors.js';
import { recordAuditLog } from '../audit/audit.service.js';

export async function updateUserProfile(
  userId: string,
  gymId: string,
  input: UpdateUserProfileInput,
) {
  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: {
        fullName: input.fullName.trim(),
        phone: input.phone ? normalizeIndianPhone(input.phone) : null,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
      },
    });

    await recordAuditLog({
      gymId,
      actorUserId: userId,
      action: 'USER_PROFILE_UPDATED',
      entityType: 'User',
      entityId: userId,
      tx,
    });

    return user;
  });

  invalidateAuthUserCache(userId);
  return updated;
}

export async function changeUserPassword(
  userId: string,
  gymId: string,
  currentSessionId: string,
  input: ChangePasswordInput,
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new UnauthorizedError();

  const matches = await verifyPassword(user.passwordHash, input.currentPassword);
  if (!matches) {
    throw new BadRequestError('Current password is incorrect');
  }

  const newHash = await hashPassword(input.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    await tx.authSession.updateMany({
      where: {
        userId,
        id: { not: currentSessionId },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog({
      gymId,
      actorUserId: userId,
      action: 'PASSWORD_CHANGED',
      entityType: 'User',
      entityId: userId,
      tx,
    });
  });

  invalidateAuthUserCache(userId);
  return { changed: true };
}

export async function getNotificationPreferences(gymId: string, userId: string) {
  return prisma.notificationPreference.upsert({
    where: { gymId_userId: { gymId, userId } },
    create: { gymId, userId },
    update: {},
  });
}

export async function updateNotificationPreferences(
  gymId: string,
  userId: string,
  input: UpdateNotificationPreferencesInput,
) {
  const days = Array.from(new Set(input.reminderScheduleDays)).sort((a, b) => b - a);
  const updated = await prisma.$transaction(async (tx) => {
    const pref = await tx.notificationPreference.upsert({
      where: { gymId_userId: { gymId, userId } },
      create: {
        gymId,
        userId,
        ...input,
        reminderScheduleDays: days,
      },
      update: {
        expiryAlertsInApp: input.expiryAlertsInApp,
        paymentAlertsInApp: input.paymentAlertsInApp,
        dailySummaryEmail: input.dailySummaryEmail,
        dailySummaryWhatsApp: input.dailySummaryWhatsApp,
        reminderScheduleDays: days,
      },
    });

    await recordAuditLog({
      gymId,
      actorUserId: userId,
      action: 'NOTIFICATION_PREFERENCES_UPDATED',
      entityType: 'NotificationPreference',
      entityId: pref.id,
      tx,
    });

    return pref;
  });

  return updated;
}
