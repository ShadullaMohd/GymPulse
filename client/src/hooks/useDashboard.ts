import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { DateFilterPreset } from '@fitledger/shared';
import { apiRequest } from '@/services/apiClient';

export interface DashboardSummaryDto {
  dateRange: {
    preset: DateFilterPreset;
    fromIso: string;
    toIso: string;
    todayIso: string;
  };
  kpis: {
    totalMembers: number;
    activeMembers: number;
    expiringSoon: number;
    expiredMembers: number;
    pendingPaymentsAmount: number;
    pendingPaymentsCount: number;
    monthlyRevenue: number;
    periodRevenue: number;
  };
  membershipOverview: {
    statusBreakdown: Array<{ name: string; key: string; count: number }>;
    planBreakdown: Array<{ planName: string; count: number }>;
  };
  revenueAnalytics: {
    series: Array<{
      date: string;
      label: string;
      revenue: number;
      collections: number;
      refunds: number;
    }>;
    byMethod: Array<{ method: string; amount: number }>;
  };
  recentRegistrations: Array<{
    id: string;
    memberCode: string;
    fullName: string;
    phone: string;
    joiningDate: string;
    currentPlan: string | null;
    status: string;
  }>;
  upcomingExpirations: Array<{
    id: string;
    memberId: string;
    planNameSnapshot: string;
    expiryDate: string;
    daysRemaining: number;
    paymentStatus: string;
    member: {
      id: string;
      memberCode: string;
      fullName: string;
      phone: string;
    };
  }>;
  pendingPayments: Array<{
    membershipId: string;
    memberId: string;
    memberName: string;
    memberCode: string;
    phone: string;
    planName: string;
    finalAmount: number;
    paidAmount: number;
    outstandingBalance: number;
    paymentStatus: string;
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    actorName: string;
    createdAt: string;
  }>;
}

export function useDashboard(params: {
  preset: DateFilterPreset;
  fromDate?: string;
  toDate?: string;
}) {
  return useQuery({
    queryKey: ['dashboard', params],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const sp = new URLSearchParams({ preset: params.preset });
      if (params.preset === 'custom' && params.fromDate && params.toDate) {
        sp.set('fromDate', params.fromDate);
        sp.set('toDate', params.toDate);
      }
      const res = await apiRequest<DashboardSummaryDto>(`/dashboard?${sp.toString()}`);
      return res.data;
    },
  });
}
