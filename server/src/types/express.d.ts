import type { GymFeatureFlags, PlatformRole, UserRole } from '@fitledger/shared';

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

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      superAdmin?: SuperAdminAuthContext;
    }
  }
}

export {};
