import type { GymFeatureFlags, PlatformRole, UserRole } from '@fitledger/shared';
import type { formatGymSummary } from '../utils/gymSummary.js';

export interface AuthContext {
  userId: string;
  platformRole: PlatformRole;
  gymId: string;
  role: UserRole;
  sessionId: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  gymName: string;
  timezone: string;
  currency: string;
  expiryThresholdDays: number;
  enabledFeatures: GymFeatureFlags;
}

export interface SuperAdminAuthContext {
  userId: string;
  platformRole: 'SUPER_ADMIN';
  sessionId: string;
  email: string | null;
  phone: string | null;
  fullName: string;
}

export interface SessionProfileContext {
  user: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    platformRole: PlatformRole;
    role: UserRole | null;
    lastLoginAt: Date | null;
    createdAt: Date;
  };
  gym: ReturnType<typeof formatGymSummary> | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      superAdmin?: SuperAdminAuthContext;
      sessionProfile?: SessionProfileContext;
    }
  }
}

export {};
