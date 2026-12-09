import type { Prisma } from '@prisma/client';
import {
  approxDaysFromDuration,
  DEFAULT_GYM_FEATURES,
  normalizeGymFeatures,
  normalizeIndianPhone,
  type ForgotPasswordInput,
  type GymFeatureFlags,
  type LoginInput,
  type ResetPasswordInput,
  type SubscriptionStatus,
  type SubscriptionTier,
} from '@fitledger/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { prisma } from '../../config/prisma.js';
import { signAccessToken } from '../../middleware/auth.js';
import { emailService } from '../../services/email.service.js';
import {
  generateRandomToken,
  hashPassword,
  sha256,
  verifyPassword,
} from '../../utils/crypto.js';
import { BadRequestError, UnauthorizedError } from '../../utils/errors.js';
import { recordAuditLog } from '../audit/audit.service.js';

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export function slugifyGymName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = generateRandomToken(3);
  return `${base || 'gym'}-${suffix}`;
}

function refreshExpiryDate(): Date {
  const dt = new Date();
  dt.setDate(dt.getDate() + env.JWT_REFRESH_EXPIRES_DAYS);
  return dt;
}

export async function provisionGymWithOwnerTx(
  tx: Prisma.TransactionClient,
  params: {
    ownerFullName: string;
    ownerEmail?: string | null;
    ownerPhone?: string | null;
    passwordHash: string;
    gymName: string;
    tagline?: string | null;
    gymPhone?: string | null;
    gymEmail?: string | null;
    addressLine1?: string | null;
    city?: string | null;
    state?: string | null;
    postalCode?: string | null;
    gstNumber?: string | null;
    timezone: string;
    currency: string;
    expiryThresholdDays: number;
    subscriptionTier: SubscriptionTier;
    subscriptionStatus: SubscriptionStatus;
    enabledFeatures: GymFeatureFlags;
  },
) {
  const normalizedOwnerEmail = params.ownerEmail ? params.ownerEmail.trim().toLowerCase() : null;
  const normalizedOwnerPhone = params.ownerPhone ? normalizeIndianPhone(params.ownerPhone) : null;

  const user = await tx.user.create({
    data: {
      fullName: params.ownerFullName.trim(),
      email: normalizedOwnerEmail,
      phone: normalizedOwnerPhone,
      passwordHash: params.passwordHash,
      platformRole: 'USER',
    },
  });

  const trialEnds = new Date();
  trialEnds.setDate(trialEnds.getDate() + 14);

  const defaultPlans = [
    {
      name: 'Monthly',
      durationValue: 1,
      durationUnit: 'MONTHS' as const,
      price: 1500,
      description: 'Standard 1-month gym floor membership',
    },
    {
      name: 'Quarterly',
      durationValue: 3,
      durationUnit: 'MONTHS' as const,
      price: 4000,
      description: '3-month value plan with savings over monthly billing',
    },
    {
      name: 'Half-Yearly',
      durationValue: 6,
      durationUnit: 'MONTHS' as const,
      price: 7500,
      description: '6-month committed fitness membership',
    },
    {
      name: 'Annual',
      durationValue: 1,
      durationUnit: 'YEARS' as const,
      price: 13500,
      description: 'Full-year best-value membership plan',
    },
  ];

  const gym = await tx.gym.create({
    data: {
      name: params.gymName.trim(),
      slug: slugifyGymName(params.gymName),
      tagline: params.tagline ?? null,
      phone: params.gymPhone ? normalizeIndianPhone(params.gymPhone) : normalizedOwnerPhone,
      email: params.gymEmail ? params.gymEmail.trim().toLowerCase() : normalizedOwnerEmail,
      addressLine1: params.addressLine1 ?? null,
      city: params.city ?? null,
      state: params.state ?? null,
      postalCode: params.postalCode ?? null,
      gstNumber: params.gstNumber ?? null,
      timezone: params.timezone || 'Asia/Kolkata',
      currency: params.currency || 'INR',
      expiryThresholdDays: params.expiryThresholdDays ?? 7,
      subscriptionTier: params.subscriptionTier,
      subscriptionStatus: params.subscriptionStatus,
      subscriptionExpiresAt: params.subscriptionStatus === 'TRIALING' ? trialEnds : null,
      enabledFeatures: (params.enabledFeatures ?? DEFAULT_GYM_FEATURES) as Prisma.InputJsonValue,
      gymUsers: {
        create: {
          userId: user.id,
          role: 'OWNER',
          isDefault: true,
        },
      },
      notificationPreferences: {
        create: {
          userId: user.id,
        },
      },
      whatsappIntegration: {
        create: {},
      },
      membershipPlans: {
        createMany: {
          data: defaultPlans.map((p) => ({
            name: p.name,
            durationValue: p.durationValue,
            durationUnit: p.durationUnit,
            durationDaysApprox: approxDaysFromDuration(p.durationValue, p.durationUnit),
            price: p.price,
            description: p.description,
            status: 'ACTIVE',
          })),
        },
      },
    },
    include: {
      gymUsers: {
        where: { userId: user.id },
        take: 1,
      },
    },
  });

  const gymUser = gym.gymUsers[0];
  return { user, gym, gymUser };
}

export async function loginUser(input: LoginInput, meta: RequestMeta) {
  const rawIdentifier = input.identifier.trim();
  const isEmail = rawIdentifier.includes('@');

  const user = await prisma.user.findUnique({
    where: isEmail
      ? { email: rawIdentifier.toLowerCase() }
      : { phone: normalizeIndianPhone(rawIdentifier) },
    include: {
      gymUsers: {
        where: { isActive: true },
        include: { gym: true },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      },
    },
  });

  if (!user) {
    throw new UnauthorizedError('Invalid credentials or account not authorized');
  }

  const passwordValid = await verifyPassword(user.passwordHash, input.password);
  if (!passwordValid) {
    throw new UnauthorizedError('Invalid credentials or account not authorized');
  }

  if (!user.isActive) {
    throw new UnauthorizedError('Your account has been disabled by the administrator');
  }

  const rawRefreshToken = generateRandomToken(32);
  const refreshTokenHash = sha256(rawRefreshToken);

  if (user.platformRole === 'SUPER_ADMIN') {
    const session = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      const created = await tx.authSession.create({
        data: {
          userId: user.id,
          activeGymId: null,
          refreshTokenHash,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
          expiresAt: refreshExpiryDate(),
        },
      });

      await recordAuditLog({
        gymId: null,
        actorUserId: user.id,
        action: 'SUPER_ADMIN_LOGIN',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        tx,
      });

      return created;
    });

    const accessToken = signAccessToken({
      sub: user.id,
      platformRole: 'SUPER_ADMIN',
      gymId: null,
      role: null,
      sessionId: session.id,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        platformRole: 'SUPER_ADMIN' as const,
        role: null,
      },
      gym: null,
    };
  }

  const activeGymLink = user.gymUsers.find((gu) => gu.gym.isActive);
  if (!activeGymLink) {
    const hasDisabledGym = user.gymUsers.some((gu) => !gu.gym.isActive);
    throw new UnauthorizedError(
      hasDisabledGym
        ? 'Your gym workspace has been disabled by the administrator'
        : 'No active gym access is assigned to this account',
    );
  }

  const session = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const createdSession = await tx.authSession.create({
      data: {
        userId: user.id,
        activeGymId: activeGymLink.gymId,
        refreshTokenHash,
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        expiresAt: refreshExpiryDate(),
      },
    });

    await recordAuditLog({
      gymId: activeGymLink.gymId,
      actorUserId: user.id,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.id,
      metadata: { identifier: isEmail ? user.email : user.phone },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      tx,
    });

    return createdSession;
  });

  const accessToken = signAccessToken({
    sub: user.id,
    platformRole: user.platformRole,
    gymId: activeGymLink.gymId,
    role: activeGymLink.role,
    sessionId: session.id,
  });

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      platformRole: user.platformRole,
      role: activeGymLink.role,
    },
    gym: formatGymSummary(activeGymLink.gym),
  };
}

export async function refreshAuthSession(rawRefreshToken: string | undefined) {
  if (!rawRefreshToken) {
    throw new UnauthorizedError('Refresh token missing');
  }

  const tokenHash = sha256(rawRefreshToken);
  const session = await prisma.authSession.findUnique({
    where: { refreshTokenHash: tokenHash },
    include: {
      user: true,
      activeGym: true,
    },
  });

  if (!session || session.revokedAt || session.expiresAt <= new Date() || !session.user.isActive) {
    throw new UnauthorizedError('Refresh session expired');
  }

  const nextRefreshToken = generateRandomToken(32);
  const nextRefreshHash = sha256(nextRefreshToken);

  if (session.user.platformRole === 'SUPER_ADMIN' && !session.activeGymId) {
    await prisma.authSession.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: nextRefreshHash,
        expiresAt: refreshExpiryDate(),
      },
    });

    const accessToken = signAccessToken({
      sub: session.userId,
      platformRole: 'SUPER_ADMIN',
      gymId: null,
      role: null,
      sessionId: session.id,
    });

    return {
      accessToken,
      refreshToken: nextRefreshToken,
      user: {
        id: session.user.id,
        fullName: session.user.fullName,
        email: session.user.email,
        phone: session.user.phone,
        platformRole: 'SUPER_ADMIN' as const,
        role: null,
      },
      gym: null,
    };
  }

  if (!session.activeGym || !session.activeGym.isActive) {
    throw new UnauthorizedError('Gym workspace is disabled');
  }

  const gymUser = await prisma.gymUser.findUnique({
    where: {
      gymId_userId: {
        gymId: session.activeGym.id,
        userId: session.userId,
      },
    },
  });

  if (!gymUser || !gymUser.isActive) {
    throw new UnauthorizedError('Gym access revoked');
  }

  await prisma.authSession.update({
    where: { id: session.id },
    data: {
      refreshTokenHash: nextRefreshHash,
      expiresAt: refreshExpiryDate(),
    },
  });

  const accessToken = signAccessToken({
    sub: session.userId,
    platformRole: session.user.platformRole,
    gymId: session.activeGym.id,
    role: gymUser.role,
    sessionId: session.id,
  });

  return {
    accessToken,
    refreshToken: nextRefreshToken,
    user: {
      id: session.user.id,
      fullName: session.user.fullName,
      email: session.user.email,
      phone: session.user.phone,
      platformRole: session.user.platformRole,
      role: gymUser.role,
    },
    gym: formatGymSummary(session.activeGym),
  };
}

export async function logoutSession(sessionId: string | undefined, rawRefreshToken?: string) {
  if (sessionId) {
    await prisma.authSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return;
  }
  if (rawRefreshToken) {
    await prisma.authSession.updateMany({
      where: { refreshTokenHash: sha256(rawRefreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

export async function requestPasswordReset(input: ForgotPasswordInput) {
  const email = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, fullName: true, email: true, isActive: true },
  });

  if (!user || !user.isActive || !user.email) {
    return;
  }

  const rawToken = generateRandomToken(32);
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });
  });

  const resetUrl = `${env.CLIENT_URL}/reset-password?token=${rawToken}`;
  await emailService.send({
    to: user.email,
    subject: 'Reset your GymPulse password',
    text: `Hello ${user.fullName},\n\nUse the link below within 30 minutes to reset your GymPulse password:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this message.`,
  });
}

export async function resetUserPassword(input: ResetPasswordInput, meta: RequestMeta) {
  const tokenHash = sha256(input.token.trim());
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          gymUsers: {
            where: { isActive: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!record || record.usedAt || record.expiresAt <= new Date() || !record.user.isActive) {
    throw new BadRequestError('Reset link is invalid or has expired');
  }

  const passwordHash = await hashPassword(input.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });

    await tx.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });

    await tx.authSession.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const primaryGymId = record.user.gymUsers[0]?.gymId ?? null;
    await recordAuditLog({
      gymId: primaryGymId,
      actorUserId: record.userId,
      action: 'PASSWORD_RESET',
      entityType: 'User',
      entityId: record.userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      tx,
    });
  });
}

export async function getAuthenticatedProfile(userId: string, gymId: string | null) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      platformRole: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new UnauthorizedError('Account not found');
  }

  if (user.platformRole === 'SUPER_ADMIN' && !gymId) {
    return {
      user: {
        ...user,
        role: null,
      },
      gym: null,
    };
  }

  if (!gymId) {
    throw new UnauthorizedError('Authenticated gym workspace not found');
  }

  const gymUser = await prisma.gymUser.findUnique({
    where: { gymId_userId: { gymId, userId } },
    include: { gym: true },
  });

  if (!gymUser || !gymUser.isActive || !gymUser.gym.isActive) {
    throw new UnauthorizedError('Authenticated workspace is inactive');
  }

  return {
    user: {
      ...user,
      role: gymUser.role,
    },
    gym: formatGymSummary(gymUser.gym),
  };
}

export async function bootstrapSuperAdminIfConfigured(): Promise<void> {
  if (!env.SUPER_ADMIN_PASSWORD || (!env.SUPER_ADMIN_EMAIL && !env.SUPER_ADMIN_PHONE)) {
    return;
  }

  const email = env.SUPER_ADMIN_EMAIL?.trim().toLowerCase() || null;
  const phone = env.SUPER_ADMIN_PHONE ? normalizeIndianPhone(env.SUPER_ADMIN_PHONE) : null;

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        ...(email ? [{ email }] : []),
        ...(phone ? [{ phone }] : []),
      ],
    },
    select: { id: true },
  });

  if (existing) return;

  const passwordHash = await hashPassword(env.SUPER_ADMIN_PASSWORD);
  await prisma.user.create({
    data: {
      fullName: env.SUPER_ADMIN_NAME || 'GymPulse Super Admin',
      email,
      phone,
      passwordHash,
      platformRole: 'SUPER_ADMIN',
    },
  });
  logger.info({ email, phone }, 'Bootstrapped Super Admin account from environment');
}

export function formatGymSummary(gym: {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  logoUrl: string | null;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string;
  gstNumber: string | null;
  timezone: string;
  currency: string;
  expiryThresholdDays: number;
  subscriptionTier: string;
  subscriptionStatus: string;
  subscriptionExpiresAt: Date | null;
  enabledFeatures: unknown;
  isActive: boolean;
}) {
  return {
    id: gym.id,
    name: gym.name,
    slug: gym.slug,
    tagline: gym.tagline,
    logoUrl: gym.logoUrl,
    phone: gym.phone,
    email: gym.email,
    addressLine1: gym.addressLine1,
    addressLine2: gym.addressLine2,
    city: gym.city,
    state: gym.state,
    postalCode: gym.postalCode,
    country: gym.country,
    gstNumber: gym.gstNumber,
    timezone: gym.timezone,
    currency: gym.currency,
    expiryThresholdDays: gym.expiryThresholdDays,
    subscriptionTier: gym.subscriptionTier,
    subscriptionStatus: gym.subscriptionStatus,
    subscriptionExpiresAt: gym.subscriptionExpiresAt,
    enabledFeatures: normalizeGymFeatures(gym.enabledFeatures),
    isActive: gym.isActive,
  };
}
