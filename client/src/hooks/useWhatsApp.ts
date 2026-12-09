import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  UpdateWhatsAppConfigInput,
  WhatsAppLogsQueryInput,
  WhatsAppProviderType,
} from '@fitledger/shared';
import { apiRequest } from '@/services/apiClient';

export interface WhatsAppConfigDto {
  id: string;
  provider: WhatsAppProviderType;
  isEnabled: boolean;
  phoneNumberId: string | null;
  businessAccountId: string | null;
  hasAccessToken: boolean;
  accessTokenLast4: string | null;
  apiVersion: string;
  reminderTemplateName: string;
  reminderTemplateLanguage: string;
  dailyReportTemplateName: string;
  reminderDaysBefore: number[];
  reminderSendHour: number;
  ownerReportEnabled: boolean;
  ownerWhatsAppNumber: string | null;
  ownerReportHour: number;
  updatedAt: string;
}

export interface WhatsAppLogDto {
  id: string;
  recipientPhone: string;
  messageType: string;
  templateName: string;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  errorCode: string | null;
  errorMessage: string | null;
  sentAt: string | null;
  createdAt: string;
  member: { id: string; fullName: string; memberCode: string } | null;
  membership: { id: string; planNameSnapshot: string; expiryDate: string } | null;
}

export interface JobExecutionLogDto {
  id: string;
  jobName: string;
  status: string;
  processedCount: number;
  details: Record<string, unknown> | null;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export function useWhatsAppConfig() {
  return useQuery({
    queryKey: ['whatsapp', 'config'],
    queryFn: async () => {
      const res = await apiRequest<WhatsAppConfigDto>('/whatsapp/config');
      return res.data;
    },
  });
}

export function useUpdateWhatsAppConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateWhatsAppConfigInput) =>
      apiRequest<WhatsAppConfigDto>('/whatsapp/config', { method: 'PUT', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['whatsapp', 'config'] });
      void qc.invalidateQueries({ queryKey: ['audit'] });
    },
  });
}

export function useSendManualWhatsAppReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (membershipId: string) =>
      apiRequest<WhatsAppLogDto>('/whatsapp/reminders/send', {
        method: 'POST',
        body: { membershipId },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['whatsapp', 'logs'] });
      void qc.invalidateQueries({ queryKey: ['member'] });
    },
  });
}

export function useWhatsAppLogs(query: Partial<WhatsAppLogsQueryInput>) {
  return useQuery({
    queryKey: ['whatsapp', 'logs', query],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const sp = new URLSearchParams();
      Object.entries(query).forEach(([k, v]) => {
        if (v !== undefined && v !== '') sp.set(k, String(v));
      });
      const qs = sp.toString() ? `?${sp.toString()}` : '';
      const res = await apiRequest<WhatsAppLogDto[]>(`/whatsapp/logs${qs}`);
      return { items: res.data, meta: res.meta };
    },
  });
}

export function useJobExecutionLogs() {
  return useQuery({
    queryKey: ['whatsapp', 'jobs'],
    queryFn: async () => {
      const res = await apiRequest<JobExecutionLogDto[]>('/whatsapp/jobs');
      return res.data;
    },
  });
}

export function useRunAutomationNow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest('/whatsapp/jobs/run', { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['whatsapp'] });
      void qc.invalidateQueries({ queryKey: ['memberships'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
