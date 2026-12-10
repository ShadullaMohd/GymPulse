import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import jwt from 'jsonwebtoken';
import {
  approxDaysFromDuration,
  DEFAULT_GYM_FEATURES,
  normalizeIndianPhone,
  type ForgotPasswordInput,
  type GymFeatureFlags,
  type LoginInput,
  type ResetPasswordInput,
  type SubscriptionStatus,
  type SubscriptionTier,
  type VerifyResetOtpInput,
} from '@fitledger/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { prisma } from '../../config/prisma.js';
import {
  clearAuthCache,
  invalidateAuthSessionCache,
  invalidateAuthUserCache,
  signAccessToken,
} from '../../middleware/auth.js';
import { emailService } from '../../services/email.service.js';
import {
  generateNumericOtp,
  generateRandomToken,
  hashPassword,
  sha256,
  timingSafeEqualHex,
  verifyPassword,
} from '../../utils/crypto.js';
import { AppError, BadRequestError, UnauthorizedError } from '../../utils/errors.js';
import { formatGymSummary } from '../../utils/gymSummary.js';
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

  invalidateAuthSessionCache(session.id);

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
    invalidateAuthSessionCache(sessionId);
    await prisma.authSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return;
  }
  if (rawRefreshToken) {
    clearAuthCache();
    await prisma.authSession.updateMany({
      where: { refreshTokenHash: sha256(rawRefreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

export const OTP_EXPIRY_MINUTES = 10;
export const MAX_OTP_VERIFY_ATTEMPTS = 5;
const otpVerifyAttempts = new Map<string, number>();

interface ResetVerificationPayload {
  purpose: 'password_reset_otp';
  tokenId: string;
  userId: string;
}

function hashPasswordResetOtp(tokenId: string, otp: string): string {
  return sha256(`otp:${tokenId}:${otp}`);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildResetOtpEmailHtml(fullName: string, otp: string): string {
  const safeName = escapeHtml(fullName);
  return `
  <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0F1117;color:#F8FAFC;border-radius:14px;border:1px solid #262A36;">
    <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#E2C26B;font-weight:700;">GymPulse Security</p>
    <h1 style="margin:0 0 12px;font-size:20px;color:#FFFFFF;">Password Reset Verification Code</h1>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#CBD5E1;">Hello ${safeName}, use the 6-digit verification OTP below to reset your GymPulse password. This code expires in <strong>${OTP_EXPIRY_MINUTES} minutes</strong>.</p>
    <div style="margin:20px 0;padding:18px;text-align:center;background:#171A23;border:1px solid #E2C26B;border-radius:12px;">
      <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:#E2C26B;">${otp}</span>
    </div>
    <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#94A3B8;">Do not share this OTP with anyone. If you did not request a password reset, you can safely ignore this email.</p>
  </div>`.trim();
}

export async function requestPasswordReset(input: ForgotPasswordInput) {
  if (!env.isTest && !emailService.isConfigured()) {
    throw new AppError(
      503,
      'EMAIL_NOT_CONFIGURED',
      'Email delivery service is not configured yet. Please configure BREVO_API_KEY, RESEND_API_KEY, or SMTP credentials in server environment.',
    );
  }

  const email = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, fullName: true, email: true, isActive: true },
  });

  if (!user || !user.isActive || !user.email) {
    return { sent: true, expiresInMinutes: OTP_EXPIRY_MINUTES };
  }

  const otp = generateNumericOtp(6);
  const tokenId = crypto.randomUUID();
  const tokenHash = hashPasswordResetOtp(tokenId, otp);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await prisma.$transaction(async (tx) => {
    const previousOpenTokens = await tx.passwordResetToken.findMany({
      where: { userId: user.id, usedAt: null },
      select: { id: true },
    });
    for (const prev of previousOpenTokens) {
      otpVerifyAttempts.delete(prev.id);
    }

    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await tx.passwordResetToken.create({
      data: {
        id: tokenId,
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });
  });

  try {
    await emailService.send({
      to: user.email,
      subject: `${otp} is your GymPulse password reset OTP`,
      text: `Hello ${user.fullName},\n\nYour 6-digit verification OTP to reset your GymPulse password is: ${otp}\n\nThis code is valid for ${OTP_EXPIRY_MINUTES} minutes. Do not share it with anyone.\n\nIf you did not request this, you can safely ignore this message.`,
      html: buildResetOtpEmailHtml(user.fullName, otp),
    });
  } catch (err) {
    // Invalidate the unsent OTP token so dead mail delivery does not leave an orphan token active
    await prisma.passwordResetToken
      .update({
        where: { id: tokenId },
        data: { usedAt: new Date() },
      })
      .catch(() => undefined);

    logger.error({ err, userId: user.id }, 'Failed to send password reset OTP email');
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(
      502,
      'EMAIL_DELIVERY_FAILED',
      'Unable to send verification OTP email right now. Please try again shortly.',
    );
  }

  return { sent: true, expiresInMinutes: OTP_EXPIRY_MINUTES };
}

export async function verifyPasswordResetOtp(input: VerifyResetOtpInput) {
  const email = input.email.trim().toLowerCase();
  const otp = input.otp.trim();

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, isActive: true },
  });

  if (!user || !user.isActive) {
    throw new BadRequestError('OTP is invalid or has expired');
  }

  const record = await prisma.passwordResetToken.findFirst({
    where: { userId: user.id, usedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  if (!record || record.expiresAt <= new Date()) {
    if (record) {
      otpVerifyAttempts.delete(record.id);
    }
    throw new BadRequestError('OTP is invalid or has expired');
  }

  const candidateHash = hashPasswordResetOtp(record.id, otp);
  const matches = timingSafeEqualHex(candidateHash, record.tokenHash);

  if (!matches) {
    const attempts = (otpVerifyAttempts.get(record.id) ?? 0) + 1;
    if (attempts >= MAX_OTP_VERIFY_ATTEMPTS) {
      otpVerifyAttempts.delete(record.id);
      await prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });
      throw new BadRequestError('Too many invalid OTP attempts. Please request a new OTP.');
    }
    otpVerifyAttempts.set(record.id, attempts);
    throw new BadRequestError('Invalid OTP code. Please check your email and try again.');
  }

  otpVerifyAttempts.delete(record.id);

  const verificationToken = jwt.sign(
    {
      purpose: 'password_reset_otp',
      tokenId: record.id,
      userId: user.id,
    } satisfies ResetVerificationPayload,
    env.JWT_ACCESS_SECRET,
    { expiresIn: `${OTP_EXPIRY_MINUTES}m` },
  );

  return { verified: true, verificationToken };
}

export async function resetUserPassword(input: ResetPasswordInput, meta: RequestMeta) {
  let payload: ResetVerificationPayload;
  try {
    payload = jwt.verify(input.verificationToken.trim(), env.JWT_ACCESS_SECRET) as ResetVerificationPayload;
  } catch {
    throw new BadRequestError('OTP verification has expired. Please request a new OTP.');
  }

  if (
    !payload ||
    payload.purpose !== 'password_reset_otp' ||
    !payload.tokenId ||
    !payload.userId
  ) {
    throw new BadRequestError('Invalid password reset session. Please verify OTP again.');
  }

  const record = await prisma.passwordResetToken.findUnique({
    where: { id: payload.tokenId },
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

  if (
    !record ||
    record.userId !== payload.userId ||
    record.usedAt ||
    record.expiresAt <= new Date() ||
    !record.user.isActive
  ) {
    throw new BadRequestError('OTP is invalid, already used, or has expired');
  }

  const passwordHash = await hashPassword(input.newPassword);

  await prisma.$transaction(async (tx) => {
    const consumed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    if (consumed.count !== 1) {
      throw new BadRequestError('OTP has already been used. Please request a new OTP.');
    }

    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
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

  otpVerifyAttempts.delete(record.id);
  invalidateAuthUserCache(record.userId);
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

export { formatGymSummary };
