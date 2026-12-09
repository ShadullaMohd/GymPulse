import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AssignMembershipInput,
  CancelMembershipInput,
  ExtendMembershipInput,
  MembershipQueryInput,
  RenewMembershipInput,
  UpgradeMembershipInput,
} from '@fitledger/shared';
import { apiRequest } from '@/services/apiClient';
import type { MembershipDto } from '@/types/domain';

interface MembershipListResponse {
  items: MembershipDto[];
  tabCounts: Record<string, number>;
}

function toQueryString(params: Partial<MembershipQueryInput>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== '') {
      sp.set(key, String(val));
    }
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export function useMemberships(query: Partial<MembershipQueryInput>) {
  return useQuery({
    queryKey: ['memberships', query],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<MembershipListResponse>(`/memberships${toQueryString(query)}`);
      return { ...res.data, meta: res.meta };
    },
  });
}

function invalidateAllMembershipRelated(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['memberships'] });
  void qc.invalidateQueries({ queryKey: ['members'] });
  void qc.invalidateQueries({ queryKey: ['member'] });
  void qc.invalidateQueries({ queryKey: ['payments'] });
  void qc.invalidateQueries({ queryKey: ['dashboard'] });
  void qc.invalidateQueries({ queryKey: ['plans'] });
}

export function useAssignMembership() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AssignMembershipInput) =>
      apiRequest<MembershipDto>('/memberships/assign', { method: 'POST', body: input }),
    onSuccess: () => invalidateAllMembershipRelated(qc),
  });
}

export function useRenewMembership() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: RenewMembershipInput }) =>
      apiRequest<MembershipDto>(`/memberships/${id}/renew`, { method: 'POST', body: input }),
    onSuccess: () => invalidateAllMembershipRelated(qc),
  });
}

export function useExtendMembership() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ExtendMembershipInput }) =>
      apiRequest<MembershipDto>(`/memberships/${id}/extend`, { method: 'POST', body: input }),
    onSuccess: () => invalidateAllMembershipRelated(qc),
  });
}

export function useUpgradeMembership() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpgradeMembershipInput }) =>
      apiRequest<MembershipDto>(`/memberships/${id}/upgrade`, { method: 'POST', body: input }),
    onSuccess: () => invalidateAllMembershipRelated(qc),
  });
}

export function useCancelMembership() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: CancelMembershipInput }) =>
      apiRequest<MembershipDto>(`/memberships/${id}/cancel`, { method: 'POST', body: input }),
    onSuccess: () => invalidateAllMembershipRelated(qc),
  });
}
