import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import {
  normalizeGymFeatures,
  type GymFeatureKey,
  type PlatformRole,
  type UserRole,
} from '@fitledger/shared';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { generateRandomToken } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export const ACCESS_COOKIE_NAME = 'fitledger_access';
export const REFRESH_COOKIE_NAME = 'fitledger_refresh';
export const CSRF_COOKIE_NAME = 'fitledger_csrf';

export interface AccessTokenPayload {
  sub: string;
  platformRole: PlatformRole;
  gymId: string | null;
  role: UserRole | null;
  sessionId: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
  existingCsrf?: string,
): string {
  const csrfToken = existingCsrf || generateRandomToken(24);
  const secure = env.COOKIE_SECURE;

  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 15 * 60 * 1000,
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });

  return csrfToken;
}

export function clearAuthCookies(res: Response): void {
  const secure = env.COOKIE_SECURE;
  res.clearCookie(ACCESS_COOKIE_NAME, { httpOnly: true, secure, sameSite: 'lax', path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/api/v1/auth',
  });
  res.clearCookie(CSRF_COOKIE_NAME, { httpOnly: false, secure, sameSite: 'lax', path: '/' });
}

async function resolveActiveSession(req: Request) {
  const token = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
  if (!token) {
    throw new UnauthorizedError('Authentication required');
  }

  let decoded: AccessTokenPayload;
  try {
    decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  } catch {
    throw new UnauthorizedError('Session expired or invalid');
  }

  const session = await prisma.authSession.findFirst({
    where: {
      id: decoded.sessionId,
      userId: decoded.sub,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          phone: true,
          fullName: true,
          platformRole: true,
          isActive: true,
        },
      },
      activeGym: {
        select: {
          id: true,
          name: true,
          timezone: true,
          currency: true,
          expiryThresholdDays: true,
          enabledFeatures: true,
          isActive: true,
        },
      },
    },
  });

  if (!session || !session.user.isActive) {
    throw new UnauthorizedError('Session is no longer valid');
  }

  return session;
}

export async function requireSession(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await resolveActiveSession(req);

    if (session.user.platformRole === 'SUPER_ADMIN' && !session.activeGymId) {
      req.superAdmin = {
        userId: session.userId,
        platformRole: 'SUPER_ADMIN',
        sessionId: session.id,
        email: session.user.email,
        phone: session.user.phone,
        fullName: session.user.fullName,
      };
      next();
      return;
    }

    if (!session.activeGym || !session.activeGym.isActive) {
      throw new UnauthorizedError('Gym workspace is disabled or unavailable');
    }

    const membership = await prisma.gymUser.findUnique({
      where: {
        gymId_userId: {
          gymId: session.activeGym.id,
          userId: session.userId,
        },
      },
      select: { role: true, isActive: true },
    });

    if (!membership || !membership.isActive) {
      throw new UnauthorizedError('Gym access has been revoked');
    }

    req.auth = {
      userId: session.userId,
      platformRole: session.user.platformRole,
      gymId: session.activeGym.id,
      role: membership.role,
      sessionId: session.id,
      email: session.user.email,
      phone: session.user.phone,
      fullName: session.user.fullName,
      gymName: session.activeGym.name,
      timezone: session.activeGym.timezone,
      currency: session.activeGym.currency,
      expiryThresholdDays: session.activeGym.expiryThresholdDays,
      enabledFeatures: normalizeGymFeatures(session.activeGym.enabledFeatures),
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await resolveActiveSession(req);

    if (!session.activeGym) {
      throw new ForbiddenError('Tenant gym workspace required');
    }

    if (!session.activeGym.isActive) {
      throw new UnauthorizedError('Your gym workspace has been disabled by the administrator');
    }

    const membership = await prisma.gymUser.findUnique({
      where: {
        gymId_userId: {
          gymId: session.activeGym.id,
          userId: session.userId,
        },
      },
      select: { role: true, isActive: true },
    });

    if (!membership || !membership.isActive) {
      throw new UnauthorizedError('Gym access has been revoked');
    }

    req.auth = {
      userId: session.userId,
      platformRole: session.user.platformRole,
      gymId: session.activeGym.id,
      role: membership.role,
      sessionId: session.id,
      email: session.user.email,
      phone: session.user.phone,
      fullName: session.user.fullName,
      gymName: session.activeGym.name,
      timezone: session.activeGym.timezone,
      currency: session.activeGym.currency,
      expiryThresholdDays: session.activeGym.expiryThresholdDays,
      enabledFeatures: normalizeGymFeatures(session.activeGym.enabledFeatures),
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function requireSuperAdmin(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await resolveActiveSession(req);
    if (session.user.platformRole !== 'SUPER_ADMIN') {
      throw new ForbiddenError('Super Admin access required');
    }
    req.superAdmin = {
      userId: session.userId,
      platformRole: 'SUPER_ADMIN',
      sessionId: session.id,
      email: session.user.email,
      phone: session.user.phone,
      fullName: session.user.fullName,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireFeature(feature: GymFeatureKey) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError());
      return;
    }
    if (!req.auth.enabledFeatures[feature]) {
      next(
        new ForbiddenError(
          'This feature is disabled for your gym. Contact your administrator.',
          'FEATURE_DISABLED',
        ),
      );
      return;
    }
    next();
  };
}

export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  if (safeMethods.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const headerToken = req.header('x-csrf-token');

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    next(new ForbiddenError('Invalid or missing CSRF token'));
    return;
  }

  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      next(new ForbiddenError('Insufficient permissions for this action'));
      return;
    }
    next();
  };
}
