import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/services/apiClient';

export interface ReportSummaryDto {
  gymName: string;
  currency: string;
  timezone: string;
  period: 'daily' | 'weekly' | 'monthly';
  title: string;
  fromIso: string;
  toIso: string;
  todayIso: string;
  summary: {
    totalActiveMembers: number;
    newRegistrations: number;
    expiredMemberships: number;
    expiringSoon: number;
    paymentsCollectedToday: number;
    pendingPaymentsAmount: number;
    pendingPaymentsCount: number;
    totalCollections: number;
    totalRefunds: number;
    totalRevenue: number;
  };
  methodBreakdown: Array<{ method: string; amount: number; count: number }>;
  transactions: Array<{
    id: string;
    receiptNumber: string;
    memberId: string;
    memberCode: string;
    memberName: string;
    planName: string;
    type: 'PAYMENT' | 'REFUND';
    method: string;
    amount: number;
    paymentDate: string;
    transactionReference: string | null;
  }>;
  newMembersList: Array<{
    id: string;
    memberCode: string;
    fullName: string;
    phone: string;
    joiningDate: string;
  }>;
  expiringList: Array<{
    id: string;
    memberId: string;
    memberCode: string;
    memberName: string;
    phone: string;
    planName: string;
    expiryDate: string;
  }>;
}

export function useReportSummary(params: {
  period: 'daily' | 'weekly' | 'monthly';
  date?: string;
  fromDate?: string;
  toDate?: string;
}) {
  return useQuery({
    queryKey: ['reports', params],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const sp = new URLSearchParams({ period: params.period });
      if (params.date) sp.set('date', params.date);
      if (params.fromDate && params.toDate) {
        sp.set('fromDate', params.fromDate);
        sp.set('toDate', params.toDate);
      }
      const res = await apiRequest<ReportSummaryDto>(`/reports/summary?${sp.toString()}`);
      return res.data;
    },
  });
}
