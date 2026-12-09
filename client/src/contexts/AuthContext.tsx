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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [gym, setGym] = useState<AuthGym | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await apiRequest<AuthSessionResponse>('/auth/me');
      if (res.data.csrfToken) setCsrfToken(res.data.csrfToken);
      setUser(res.data.user);
      setGym(res.data.gym);
    } catch {
      setUser(null);
      setGym(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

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
      setUser(res.data.user);
      setGym(res.data.gym);
      return res.data;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      setCsrfToken(null);
      setUser(null);
      setGym(null);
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
