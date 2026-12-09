import type { Prisma } from '@prisma/client';
import {
  DEFAULT_GYM_FEATURES,
  normalizeGymFeatures,
  normalizeIndianPhone,
  type SuperAdminAddGymUserInput,
  type SuperAdminCreateGymInput,
  type SuperAdminGymQueryInput,
  type SuperAdminUpdateGymFeaturesInput,
  type SuperAdminUserQueryInput,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import { invalidateAuthGymCache, invalidateAuthUserCache } from '../../middleware/auth.js';
import { hashPassword } from '../../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { buildPaginationMeta } from '../../utils/response.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { formatGymSummary, provisionGymWithOwnerTx, type RequestMeta } from '../auth/auth.service.js';

export async function getPlatformOverview() {
  const [
    totalGyms,
    activeGyms,
    totalUsers,
    activeUsers,
    totalMembers,
    recentGyms,
    recentJobs,
    recentAdminAudits,
  ] = await Promise.all([
    prisma.gym.count(),
    prisma.gym.count({ where: { isActive: true } }),
    prisma.user.count({ where: { platformRole: 'USER' } }),
    prisma.user.count({ where: { platformRole: 'USER', isActive: true } }),
    prisma.member.count({ where: { isArchived: false } }),
    prisma.gym.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        _count: { select: { members: true } },
        gymUsers: {
          where: { role: 'OWNER' },
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true, isActive: true } },
          },
          take: 1,
        },
      },
    }),
    prisma.jobExecutionLog.findMany({
      orderBy: { startedAt: 'desc' },
      take: 10,
    }),
    prisma.auditLog.findMany({
      where: { action: { startsWith: 'SUPER_ADMIN_' } },
      include: { actorUser: { select: { fullName: true } }, gym: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ]);

  return {
    kpis: {
      totalGyms,
      activeGyms,
      disabledGyms: totalGyms - activeGyms,
      totalAuthorizedUsers: totalUsers,
      activeAuthorizedUsers: activeUsers,
      totalMembersAcrossGyms: totalMembers,
    },
    recentGyms: recentGyms.map((g) => ({
      ...formatGymSummary(g),
      membersCount: g._count.members,
      owner: g.gymUsers[0]?.user ?? null,
      createdAt: g.createdAt,
    })),
    recentJobs,
    recentAdminAudits,
  };
}

export async function listGyms(query: SuperAdminGymQueryInput) {
  const where: Prisma.GymWhereInput = {
    ...(query.status === 'ACTIVE'
      ? { isActive: true }
      : query.status === 'DISABLED'
        ? { isActive: false }
        : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { city: { contains: query.search, mode: 'insensitive' } },
            { phone: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
            {
              gymUsers: {
                some: {
                  user: {
                    OR: [
                      { fullName: { contains: query.search, mode: 'insensitive' } },
                      { email: { contains: query.search, mode: 'insensitive' } },
                      { phone: { contains: query.search, mode: 'insensitive' } },
                    ],
                  },
                },
              },
            },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, gyms] = await Promise.all([
    prisma.gym.count({ where }),
    prisma.gym.findMany({
      where,
      include: {
        _count: { select: { members: true, gymUsers: true } },
        gymUsers: {
          where: { role: 'OWNER' },
          include: {
            user: {
              select: { id: true, fullName: true, email: true, phone: true, isActive: true },
            },
          },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
  ]);

  return {
    items: gyms.map((g) => ({
      ...formatGymSummary(g),
      membersCount: g._count.members,
      usersCount: g._count.gymUsers,
      owner: g.gymUsers[0]?.user ?? null,
      createdAt: g.createdAt,
    })),
    meta: buildPaginationMeta(query.page, query.pageSize, total),
  };
}

async function assertUniqueCredentials(email?: string | null, phone?: string | null) {
  const normalizedEmail = email ? email.trim().toLowerCase() : null;
  const normalizedPhone = phone ? normalizeIndianPhone(phone) : null;

  if (!normalizedEmail && !normalizedPhone) {
    throw new BadRequestError('Provide at least an email address or phone number');
  }

  const [dupEmail, dupPhone] = await Promise.all([
    normalizedEmail
      ? prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } })
      : Promise.resolve(null),
    normalizedPhone
      ? prisma.user.findUnique({ where: { phone: normalizedPhone }, select: { id: true } })
      : Promise.resolve(null),
  ]);

  if (dupEmail) {
    throw new ConflictError(`An account with email "${normalizedEmail}" already exists`);
  }
  if (dupPhone) {
    throw new ConflictError(`An account with phone "${normalizedPhone}" already exists`);
  }

  return { normalizedEmail, normalizedPhone };
}

export async function provisionGym(
  superAdminUserId: string,
  input: SuperAdminCreateGymInput,
  meta: RequestMeta,
) {
  const { normalizedEmail, normalizedPhone } = await assertUniqueCredentials(
    input.ownerEmail,
    input.ownerPhone,
  );
  const passwordHash = await hashPassword(input.initialPassword);

  const created = await prisma.$transaction(async (tx) => {
    const result = await provisionGymWithOwnerTx(tx, {
      ownerFullName: input.ownerFullName,
      ownerEmail: normalizedEmail,
      ownerPhone: normalizedPhone,
      passwordHash,
      gymName: input.gymName,
      tagline: input.tagline,
      gymPhone: input.gymPhone,
      gymEmail: input.gymEmail,
      addressLine1: input.addressLine1,
      city: input.city,
      state: input.state,
      postalCode: input.postalCode,
      gstNumber: input.gstNumber,
      timezone: input.timezone || 'Asia/Kolkata',
      currency: input.currency || 'INR',
      expiryThresholdDays: input.expiryThresholdDays ?? 7,
      subscriptionTier: input.subscriptionTier,
      subscriptionStatus: input.subscriptionStatus,
      enabledFeatures: { ...DEFAULT_GYM_FEATURES, ...input.enabledFeatures },
    });

    await recordAuditLog({
      gymId: result.gym.id,
      actorUserId: superAdminUserId,
      action: 'SUPER_ADMIN_GYM_PROVISIONED',
      entityType: 'Gym',
      entityId: result.gym.id,
      metadata: {
        gymName: result.gym.name,
        ownerEmail: normalizedEmail,
        ownerPhone: normalizedPhone,
        enabledFeatures: result.gym.enabledFeatures,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      tx,
    });

    return result;
  });

  return {
    gym: formatGymSummary(created.gym),
    owner: {
      id: created.user.id,
      fullName: created.user.fullName,
      email: created.user.email,
      phone: created.user.phone,
      isActive: created.user.isActive,
    },
  };
}

export async function getGymDetails(gymId: string) {
  const gym = await prisma.gym.findUnique({
    where: { id: gymId },
    include: {
      _count: { select: { members: true, memberships: true, payments: true } },
      gymUsers: {
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              isActive: true,
              lastLoginAt: true,
              createdAt: true,
            },
          },
        },
        orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      },
    },
  });

  if (!gym) {
    throw new NotFoundError('Gym not found');
  }

  return {
    gym: formatGymSummary(gym),
    counts: gym._count,
    authorizedUsers: gym.gymUsers.map((gu) => ({
      gymUserId: gu.id,
      role: gu.role,
      gymUserActive: gu.isActive,
      user: gu.user,
    })),
    createdAt: gym.createdAt,
  };
}

export async function updateGymStatus(
  superAdminUserId: string,
  gymId: string,
  isActive: boolean,
  meta: RequestMeta,
) {
  const existing = await prisma.gym.findUnique({ where: { id: gymId } });
  if (!existing) throw new NotFoundError('Gym not found');

  const updated = await prisma.$transaction(async (tx) => {
    const gym = await tx.gym.update({
      where: { id: gymId },
      data: { isActive },
    });

    if (!isActive) {
      await tx.authSession.updateMany({
        where: { activeGymId: gymId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog({
      gymId,
      actorUserId: superAdminUserId,
      action: isActive ? 'SUPER_ADMIN_GYM_ACTIVATED' : 'SUPER_ADMIN_GYM_DISABLED',
      entityType: 'Gym',
      entityId: gymId,
      metadata: { isActive },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      tx,
    });

    return gym;
  });

  invalidateAuthGymCache(gymId);
  return formatGymSummary(updated);
}

export async function updateGymFeatures(
  superAdminUserId: string,
  gymId: string,
  input: SuperAdminUpdateGymFeaturesInput,
  meta: RequestMeta,
) {
  const existing = await prisma.gym.findUnique({ where: { id: gymId } });
  if (!existing) throw new NotFoundError('Gym not found');

  const currentFeatures = normalizeGymFeatures(existing.enabledFeatures);
  const nextFeatures = {
    ...currentFeatures,
    ...input.enabledFeatures,
  };

  const updated = await prisma.$transaction(async (tx) => {
    const gym = await tx.gym.update({
      where: { id: gymId },
      data: {
        enabledFeatures: nextFeatures as Prisma.InputJsonValue,
        ...(input.subscriptionTier ? { subscriptionTier: input.subscriptionTier } : {}),
        ...(input.subscriptionStatus ? { subscriptionStatus: input.subscriptionStatus } : {}),
      },
    });

    await recordAuditLog({
      gymId,
      actorUserId: superAdminUserId,
      action: 'SUPER_ADMIN_FEATURES_UPDATED',
      entityType: 'Gym',
      entityId: gymId,
      metadata: {
        enabledFeatures: nextFeatures,
        subscriptionTier: gym.subscriptionTier,
        subscriptionStatus: gym.subscriptionStatus,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      tx,
    });

    return gym;
  });

  invalidateAuthGymCache(gymId);
  return formatGymSummary(updated);
}

export async function addAuthorizedUserToGym(
  superAdminUserId: string,
  gymId: string,
  input: SuperAdminAddGymUserInput,
  meta: RequestMeta,
) {
  const gym = await prisma.gym.findUnique({ where: { id: gymId } });
  if (!gym) throw new NotFoundError('Gym not found');

  const { normalizedEmail, normalizedPhone } = await assertUniqueCredentials(
    input.email,
    input.phone,
  );
  const passwordHash = await hashPassword(input.password);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        fullName: input.fullName.trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        passwordHash,
        platformRole: 'USER',
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
      },
    });

    await tx.gymUser.create({
      data: {
        gymId,
        userId: user.id,
        role: input.role,
        isDefault: true,
      },
    });

    await tx.notificationPreference.create({
      data: { gymId, userId: user.id },
    });

    await recordAuditLog({
      gymId,
      actorUserId: superAdminUserId,
      action: 'SUPER_ADMIN_USER_AUTHORIZED',
      entityType: 'User',
      entityId: user.id,
      metadata: {
        email: normalizedEmail,
        phone: normalizedPhone,
        role: input.role,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      tx,
    });

    return user;
  });

  return created;
}

export async function listAuthorizedUsers(query: SuperAdminUserQueryInput) {
  const where: Prisma.UserWhereInput = {
    platformRole: 'USER',
    ...(query.status === 'ACTIVE'
      ? { isActive: true }
      : query.status === 'DISABLED'
        ? { isActive: false }
        : {}),
    ...(query.search
      ? {
          OR: [
            { fullName: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
            { phone: { contains: query.search, mode: 'insensitive' } },
            {
              gymUsers: {
                some: { gym: { name: { contains: query.search, mode: 'insensitive' } } },
              },
            },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        gymUsers: {
          include: {
            gym: { select: { id: true, name: true, isActive: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
  ]);

  return {
    items: users,
    meta: buildPaginationMeta(query.page, query.pageSize, total),
  };
}

export async function updateAuthorizedUserStatus(
  superAdminUserId: string,
  targetUserId: string,
  isActive: boolean,
  meta: RequestMeta,
) {
  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: { gymUsers: { take: 1 } },
  });
  if (!user || user.platformRole === 'SUPER_ADMIN') {
    throw new NotFoundError('Authorized user not found');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.user.update({
      where: { id: targetUserId },
      data: { isActive },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isActive: true,
      },
    });

    if (!isActive) {
      await tx.authSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog({
      gymId: user.gymUsers[0]?.gymId ?? null,
      actorUserId: superAdminUserId,
      action: isActive ? 'SUPER_ADMIN_USER_ACTIVATED' : 'SUPER_ADMIN_USER_DISABLED',
      entityType: 'User',
      entityId: targetUserId,
      metadata: { isActive },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      tx,
    });

    return row;
  });

  invalidateAuthUserCache(targetUserId);
  return updated;
}

export async function resetAuthorizedUserPassword(
  superAdminUserId: string,
  targetUserId: string,
  newPassword: string,
  meta: RequestMeta,
) {
  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: { gymUsers: { take: 1 } },
  });
  if (!user || user.platformRole === 'SUPER_ADMIN') {
    throw new NotFoundError('Authorized user not found');
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: targetUserId },
      data: { passwordHash },
    });

    await tx.authSession.updateMany({
      where: { userId: targetUserId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog({
      gymId: user.gymUsers[0]?.gymId ?? null,
      actorUserId: superAdminUserId,
      action: 'SUPER_ADMIN_PASSWORD_RESET',
      entityType: 'User',
      entityId: targetUserId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      tx,
    });
  });

  invalidateAuthUserCache(targetUserId);
  return { reset: true };
}
