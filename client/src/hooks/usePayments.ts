import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  PaymentQueryInput,
  RecordPaymentInput,
  RefundPaymentInput,
  SettlePendingPaymentInput,
} from '@fitledger/shared';
import { apiRequest } from '@/services/apiClient';
import type { PaymentDto } from '@/types/domain';

export interface PaymentSummaryDto {
  totalCollected: number;
  totalRefunded: number;
  netRevenue: number;
  pendingAmount: number;
  pendingCount: number;
}

export interface OutstandingMembershipDto {
  id: string;
  planNameSnapshot: string;
  finalAmount: number;
  paidAmount: number;
  outstandingBalance: number;
  paymentStatus: string;
  status: string;
  member: {
    id: string;
    memberCode: string;
    fullName: string;
    phone: string;
    isArchived: boolean;
  };
}

export interface ReceiptDataDto {
  gym: {
    name: string;
    phone: string | null;
    email: string | null;
    addressLine1: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    gstNumber: string | null;
    currency: string;
    timezone: string;
  };
  payment: {
    id: string;
    receiptNumber: string;
    type: 'PAYMENT' | 'REFUND';
    amount: number;
    paymentDate: string;
    paymentMethod: string;
    transactionReference: string | null;
    status: string;
    notes: string | null;
    recordedByName: string;
  };
  member: {
    id: string;
    memberCode: string;
    fullName: string;
    phone: string;
    email: string | null;
  };
  membership: {
    id: string;
    planName: string;
    startDate: string;
    expiryDate: string;
    finalAmount: number;
    paidAmount: number;
    outstandingBalance: number;
    paymentStatus: string;
  };
}

function toQueryString(params: Partial<PaymentQueryInput>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export function usePayments(query: Partial<PaymentQueryInput>) {
  return useQuery({
    queryKey: ['payments', query],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<{ items: PaymentDto[]; summary: PaymentSummaryDto }>(
        `/payments${toQueryString(query)}`,
      );
      return { ...res.data, meta: res.meta };
    },
  });
}

export function useOutstandingMemberships(enabled = true) {
  return useQuery({
    queryKey: ['payments', 'outstanding'],
    enabled,
    queryFn: async () => {
      const res = await apiRequest<OutstandingMembershipDto[]>('/payments/outstanding');
      return res.data;
    },
  });
}

export function usePaymentReceipt(paymentId: string | null) {
  return useQuery({
    queryKey: ['payments', 'receipt', paymentId],
    enabled: Boolean(paymentId),
    queryFn: async () => {
      const res = await apiRequest<ReceiptDataDto>(`/payments/${paymentId}/receipt`);
      return res.data;
    },
  });
}

function invalidatePaymentQueries(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['payments'] });
  void qc.invalidateQueries({ queryKey: ['members'] });
  void qc.invalidateQueries({ queryKey: ['member'] });
  void qc.invalidateQueries({ queryKey: ['memberships'] });
  void qc.invalidateQueries({ queryKey: ['dashboard'] });
  void qc.invalidateQueries({ queryKey: ['reports'] });
}

export function useRecordPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordPaymentInput) =>
      apiRequest<PaymentDto>('/payments', { method: 'POST', body: input }),
    onSuccess: () => invalidatePaymentQueries(qc),
  });
}

export function useRecordRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RefundPaymentInput) =>
      apiRequest<PaymentDto>('/payments/refund', { method: 'POST', body: input }),
    onSuccess: () => invalidatePaymentQueries(qc),
  });
}

export function useSettlePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: SettlePendingPaymentInput }) =>
      apiRequest<PaymentDto>(`/payments/${id}/settle`, { method: 'POST', body: input }),
    onSuccess: () => invalidatePaymentQueries(qc),
  });
}
