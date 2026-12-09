import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  GymFeatureFlags,
  SuperAdminAddGymUserInput,
  SuperAdminCreateGymInput,
  SuperAdminGymQueryInput,
  SuperAdminResetUserPasswordInput,
  SuperAdminUpdateGymFeaturesInput,
  SuperAdminUserQueryInput,
  UserRole,
} from '@fitledger/shared';
import type { AuthGym } from '@/contexts/AuthContext';
import { apiRequest } from '@/services/apiClient';

export interface SuperAdminGymListItem extends AuthGym {
  membersCount: number;
  usersCount: number;
  createdAt: string;
  owner: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    isActive: boolean;
  } | null;
}

export interface SuperAdminOverviewDto {
  kpis: {
    totalGyms: number;
    activeGyms: number;
    disabledGyms: number;
    totalAuthorizedUsers: number;
    activeAuthorizedUsers: number;
    totalMembersAcrossGyms: number;
  };
  recentGyms: SuperAdminGymListItem[];
  recentJobs: Array<{
    id: string;
    jobName: string;
    status: string;
    processedCount: number;
    startedAt: string;
  }>;
  recentAdminAudits: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    actorUser: { fullName: string } | null;
    gym: { name: string } | null;
  }>;
}

export interface SuperAdminGymDetailDto {
  gym: AuthGym & { enabledFeatures: GymFeatureFlags };
  counts: {
    members: number;
    memberships: number;
    payments: number;
  };
  authorizedUsers: Array<{
    gymUserId: string;
    role: UserRole;
    gymUserActive: boolean;
    user: {
      id: string;
      fullName: string;
      email: string | null;
      phone: string | null;
      isActive: boolean;
      lastLoginAt: string | null;
      createdAt: string;
    };
  }>;
  createdAt: string;
}

export interface SuperAdminUserListItem {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  gymUsers: Array<{
    role: UserRole;
    isActive: boolean;
    gym: { id: string; name: string; isActive: boolean };
  }>;
}

export function useSuperAdminOverview() {
  return useQuery({
    queryKey: ['super-admin', 'overview'],
    queryFn: async () => {
      const res = await apiRequest<SuperAdminOverviewDto>('/super-admin/overview');
      return res.data;
    },
  });
}

export function useSuperAdminGyms(query: Partial<SuperAdminGymQueryInput>) {
  return useQuery({
    queryKey: ['super-admin', 'gyms', query],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const sp = new URLSearchParams();
      Object.entries(query).forEach(([k, v]) => {
        if (v !== undefined && v !== '') sp.set(k, String(v));
      });
      const qs = sp.toString() ? `?${sp.toString()}` : '';
      const res = await apiRequest<SuperAdminGymListItem[]>(`/super-admin/gyms${qs}`);
      return { items: res.data, meta: res.meta };
    },
  });
}

export function useSuperAdminGymDetail(gymId: string | undefined) {
  return useQuery({
    queryKey: ['super-admin', 'gym', gymId],
    enabled: Boolean(gymId),
    queryFn: async () => {
      const res = await apiRequest<SuperAdminGymDetailDto>(`/super-admin/gyms/${gymId}`);
      return res.data;
    },
  });
}

export function useSuperAdminUsers(query: Partial<SuperAdminUserQueryInput>) {
  return useQuery({
    queryKey: ['super-admin', 'users', query],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const sp = new URLSearchParams();
      Object.entries(query).forEach(([k, v]) => {
        if (v !== undefined && v !== '') sp.set(k, String(v));
      });
      const qs = sp.toString() ? `?${sp.toString()}` : '';
      const res = await apiRequest<SuperAdminUserListItem[]>(`/super-admin/users${qs}`);
      return { items: res.data, meta: res.meta };
    },
  });
}

export function useProvisionGym() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SuperAdminCreateGymInput) =>
      apiRequest<{ gym: AuthGym; owner: { id: string } }>('/super-admin/gyms', {
        method: 'POST',
        body: input,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['super-admin'] });
    },
  });
}

export function useUpdateGymStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ gymId, isActive }: { gymId: string; isActive: boolean }) =>
      apiRequest<AuthGym>(`/super-admin/gyms/${gymId}/status`, {
        method: 'PATCH',
        body: { isActive },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['super-admin'] });
    },
  });
}

export function useUpdateGymFeatures(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SuperAdminUpdateGymFeaturesInput) =>
      apiRequest<AuthGym>(`/super-admin/gyms/${gymId}/features`, {
        method: 'PATCH',
        body: input,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['super-admin'] });
    },
  });
}

export function useAddGymUser(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SuperAdminAddGymUserInput) =>
      apiRequest(`/super-admin/gyms/${gymId}/users`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['super-admin'] });
    },
  });
}

export function useUpdateUserAccessStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      apiRequest(`/super-admin/users/${userId}/status`, {
        method: 'PATCH',
        body: { isActive },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['super-admin'] });
    },
  });
}

export function useResetUserPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: SuperAdminResetUserPasswordInput }) =>
      apiRequest(`/super-admin/users/${userId}/reset-password`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['super-admin'] });
    },
  });
}
