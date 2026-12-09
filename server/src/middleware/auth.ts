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
import { formatGymSummary } from '../utils/gymSummary.js';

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

interface ResolvedSession {
  id: string;
  userId: string;
  activeGymId: string | null;
  expiresAt: Date;
  user: {
    id: string;
    email: string | null;
    phone: string | null;
    fullName: string;
    platformRole: PlatformRole;
    isActive: boolean;
    lastLoginAt: Date | null;
    createdAt: Date;
  };
  activeGym: (ReturnType<typeof formatGymSummary> & {
    gymUsers: Array<{ role: UserRole; isActive: boolean }>;
  }) | null;
}

interface CachedSessionEntry {
  data: ResolvedSession;
  cachedAtMs: number;
}

const SESSION_CACHE_TTL_MS = 20_000;
const SESSION_CACHE_MAX_SIZE = 500;
const sessionCache = new Map<string, CachedSessionEntry>();

export function invalidateAuthSessionCache(sessionId?: string | null): void {
  if (!sessionId) return;
  sessionCache.delete(sessionId);
}

export function invalidateAuthUserCache(userId?: string | null): void {
  if (!userId) return;
  for (const [key, entry] of sessionCache.entries()) {
    if (entry.data.userId === userId) {
      sessionCache.delete(key);
    }
  }
}

export function invalidateAuthGymCache(gymId?: string | null): void {
  if (!gymId) return;
  for (const [key, entry] of sessionCache.entries()) {
    if (entry.data.activeGymId === gymId) {
      sessionCache.delete(key);
    }
  }
}

export function clearAuthCache(): void {
  sessionCache.clear();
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

function cacheSessionEntry(sessionId: string, entry: ResolvedSession): void {
  if (env.isTest) return;
  if (sessionCache.size >= SESSION_CACHE_MAX_SIZE) {
    const oldestKey = sessionCache.keys().next().value;
    if (oldestKey) sessionCache.delete(oldestKey);
  }
  sessionCache.set(sessionId, { data: entry, cachedAtMs: Date.now() });
}

async function resolveActiveSession(req: Request): Promise<ResolvedSession> {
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

  const nowMs = Date.now();
  if (!env.isTest) {
    const cached = sessionCache.get(decoded.sessionId);
    if (
      cached &&
      nowMs - cached.cachedAtMs < SESSION_CACHE_TTL_MS &&
      cached.data.userId === decoded.sub &&
      cached.data.expiresAt.getTime() > nowMs &&
      cached.data.user.isActive
    ) {
      return cached.data;
    }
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
          lastLoginAt: true,
          createdAt: true,
        },
      },
      activeGym: {
        include: {
          gymUsers: {
            where: { userId: decoded.sub },
            select: { role: true, isActive: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!session || !session.user.isActive) {
    sessionCache.delete(decoded.sessionId);
    throw new UnauthorizedError('Session is no longer valid');
  }

  const resolved: ResolvedSession = {
    id: session.id,
    userId: session.userId,
    activeGymId: session.activeGymId,
    expiresAt: session.expiresAt,
    user: session.user,
    activeGym: session.activeGym
      ? {
          ...formatGymSummary(session.activeGym),
          gymUsers: session.activeGym.gymUsers,
        }
      : null,
  };

  cacheSessionEntry(decoded.sessionId, resolved);
  return resolved;
}

function attachTenantAuth(req: Request, session: ResolvedSession): void {
  const activeGym = session.activeGym!;
  const membership = activeGym.gymUsers[0];
  if (!membership || !membership.isActive) {
    sessionCache.delete(session.id);
    throw new UnauthorizedError('Gym access has been revoked');
  }

  req.auth = {
    userId: session.userId,
    platformRole: session.user.platformRole,
    gymId: activeGym.id,
    role: membership.role,
    sessionId: session.id,
    email: session.user.email,
    phone: session.user.phone,
    fullName: session.user.fullName,
    gymName: activeGym.name,
    timezone: activeGym.timezone,
    currency: activeGym.currency,
    expiryThresholdDays: activeGym.expiryThresholdDays,
    enabledFeatures: normalizeGymFeatures(activeGym.enabledFeatures),
  };

  const { gymUsers: _ignoredMembership, ...gymSummary } = activeGym;
  req.sessionProfile = {
    user: {
      id: session.user.id,
      fullName: session.user.fullName,
      email: session.user.email,
      phone: session.user.phone,
      platformRole: session.user.platformRole,
      role: membership.role,
      lastLoginAt: session.user.lastLoginAt,
      createdAt: session.user.createdAt,
    },
    gym: gymSummary,
  };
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
      req.sessionProfile = {
        user: {
          id: session.user.id,
          fullName: session.user.fullName,
          email: session.user.email,
          phone: session.user.phone,
          platformRole: session.user.platformRole,
          role: null,
          lastLoginAt: session.user.lastLoginAt,
          createdAt: session.user.createdAt,
        },
        gym: null,
      };
      next();
      return;
    }

    if (!session.activeGym || !session.activeGym.isActive) {
      throw new UnauthorizedError('Gym workspace is disabled or unavailable');
    }

    attachTenantAuth(req, session);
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

    attachTenantAuth(req, session);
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
