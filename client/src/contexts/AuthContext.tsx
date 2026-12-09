import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type {
  GymFeatureFlags,
  LoginInput,
  PlatformRole,
  UserRole,
} from '@fitledger/shared';
import { apiRequest, setCsrfToken } from '@/services/apiClient';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  platformRole: PlatformRole;
  role: UserRole | null;
}

export interface AuthGym {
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
  subscriptionExpiresAt: string | null;
  enabledFeatures: GymFeatureFlags;
  isActive: boolean;
}

interface AuthSessionResponse {
  user: AuthUser;
  gym: AuthGym | null;
  csrfToken?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  gym: AuthGym | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  login: (input: LoginInput) => Promise<AuthSessionResponse>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setGym: (gym: AuthGym | null) => void;
  setUser: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_SNAPSHOT_KEY = 'gympulse_auth_snapshot';

interface AuthSnapshot {
  user: AuthUser;
  gym: AuthGym | null;
}

function hasSessionCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split('; ').some((row) => row.startsWith('fitledger_csrf='));
}

function readAuthSnapshot(): AuthSnapshot | null {
  if (typeof window === 'undefined' || !hasSessionCookie()) return null;
  try {
    const raw = window.sessionStorage?.getItem?.(AUTH_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSnapshot;
    if (!parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeAuthSnapshot(snapshot: AuthSnapshot | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!snapshot) {
      window.sessionStorage?.removeItem?.(AUTH_SNAPSHOT_KEY);
    } else {
      window.sessionStorage?.setItem?.(AUTH_SNAPSHOT_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // ignore storage quota or privacy restrictions
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [initialSnapshot] = useState<AuthSnapshot | null>(readAuthSnapshot);
  const [user, setUserState] = useState<AuthUser | null>(initialSnapshot?.user ?? null);
  const [gym, setGymState] = useState<AuthGym | null>(initialSnapshot?.gym ?? null);
  const [isLoading, setIsLoading] = useState(!initialSnapshot);

  const setUser = useCallback((nextUser: AuthUser) => {
    setUserState((prev) => {
      void prev;
      return nextUser;
    });
    setGymState((currentGym) => {
      writeAuthSnapshot({ user: nextUser, gym: currentGym });
      return currentGym;
    });
  }, []);

  const setGym = useCallback((nextGym: AuthGym | null) => {
    setGymState(nextGym);
    setUserState((currentUser) => {
      if (currentUser) {
        writeAuthSnapshot({ user: currentUser, gym: nextGym });
      }
      return currentUser;
    });
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await apiRequest<AuthSessionResponse>('/auth/me');
      if (res.data.csrfToken) setCsrfToken(res.data.csrfToken);
      const nextUser = res.data.user;
      const nextGym = res.data.gym;
      setUserState((prevUser) => {
        if (prevUser && prevUser.id !== nextUser.id) {
          queryClient.clear();
        }
        return nextUser;
      });
      setGymState((prevGym) => {
        if (prevGym && nextGym && prevGym.id !== nextGym.id) {
          queryClient.clear();
        }
        return nextGym;
      });
      writeAuthSnapshot({ user: nextUser, gym: nextGym });
    } catch {
      writeAuthSnapshot(null);
      queryClient.clear();
      setUserState(null);
      setGymState(null);
    } finally {
      setIsLoading(false);
    }
  }, [queryClient]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const login = useCallback(
    async (input: LoginInput): Promise<AuthSessionResponse> => {
      const res = await apiRequest<AuthSessionResponse>('/auth/login', {
        method: 'POST',
        body: input,
        skipRefresh: true,
      });
      if (res.data.csrfToken) setCsrfToken(res.data.csrfToken);
      queryClient.clear();
      setUserState(res.data.user);
      setGymState(res.data.gym);
      writeAuthSnapshot({ user: res.data.user, gym: res.data.gym });

      if (res.data.user.platformRole === 'SUPER_ADMIN') {
        void queryClient.prefetchQuery({
          queryKey: ['super-admin', 'overview'],
          queryFn: async () => (await apiRequest('/super-admin/overview')).data,
        });
      } else {
        void queryClient.prefetchQuery({
          queryKey: ['dashboard', { preset: 'this_month' }],
          queryFn: async () => (await apiRequest('/dashboard?preset=this_month')).data,
        });
      }
      return res.data;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      setCsrfToken(null);
      writeAuthSnapshot(null);
      setUserState(null);
      setGymState(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const isSuperAdmin = user?.platformRole === 'SUPER_ADMIN';

  return (
    <AuthContext.Provider
      value={{
        user,
        gym,
        isLoading,
        isAuthenticated: Boolean(user && (isSuperAdmin || gym)),
        isSuperAdmin,
        login,
        logout,
        refreshProfile,
        setGym,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
