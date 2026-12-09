import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ChangePasswordInput,
  UpdateGymProfileInput,
  UpdateNotificationPreferencesInput,
  UpdateUserProfileInput,
} from '@fitledger/shared';
import { useAuth, type AuthGym, type AuthUser } from '@/contexts/AuthContext';
import { apiRequest } from '@/services/apiClient';

export interface NotificationPreferenceDto {
  id: string;
  expiryAlertsInApp: boolean;
  paymentAlertsInApp: boolean;
  dailySummaryEmail: boolean;
  dailySummaryWhatsApp: boolean;
  reminderScheduleDays: number[];
}

export interface AuditLogDto {
  id: string;
  actorType: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actorUser: { id: string; fullName: string; email: string } | null;
}

export function useUpdateGymSettings() {
  const { setGym } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateGymProfileInput) =>
      apiRequest<AuthGym>('/gyms/current', { method: 'PUT', body: input }),
    onSuccess: (res) => {
      setGym(res.data);
      void qc.invalidateQueries();
    },
  });
}

export function useUploadGymLogo() {
  const { setGym } = useAuth();
  return useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append('logo', file);
      return apiRequest<AuthGym>('/gyms/current/logo', { method: 'POST', body: formData });
    },
    onSuccess: (res) => {
      setGym(res.data);
    },
  });
}

export function useUpdateUserProfile() {
  const { setUser } = useAuth();
  return useMutation({
    mutationFn: (input: UpdateUserProfileInput) =>
      apiRequest<AuthUser>('/settings/profile', { method: 'PUT', body: input }),
    onSuccess: (res) => {
      setUser(res.data);
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: ChangePasswordInput) =>
      apiRequest<{ changed: boolean }>('/settings/change-password', {
        method: 'POST',
        body: input,
      }),
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: ['settings', 'notifications'],
    queryFn: async () => {
      const res = await apiRequest<NotificationPreferenceDto>('/settings/notifications');
      return res.data;
    },
  });
}

export function useUpdateNotificationPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateNotificationPreferencesInput) =>
      apiRequest<NotificationPreferenceDto>('/settings/notifications', {
        method: 'PUT',
        body: input,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings', 'notifications'] });
    },
  });
}

export function useAuditLogs(params: {
  search?: string;
  entityType?: string;
  fromDate?: string;
  toDate?: string;
  page: number;
  pageSize?: number;
}) {
  return useQuery({
    queryKey: ['audit', params],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const sp = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== '') sp.set(k, String(v));
      });
      const res = await apiRequest<AuditLogDto[]>(`/audit-logs?${sp.toString()}`);
      return { items: res.data, meta: res.meta };
    },
  });
}
