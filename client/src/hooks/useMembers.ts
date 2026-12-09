import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateMemberInput, MemberQueryInput, UpdateMemberInput } from '@fitledger/shared';
import { apiRequest } from '@/services/apiClient';
import type { MemberListItemDto, MemberProfileDto } from '@/types/domain';

function toQueryString(params: Partial<MemberQueryInput>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== '') {
      sp.set(key, String(val));
    }
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export function useMembers(query: Partial<MemberQueryInput>) {
  return useQuery({
    queryKey: ['members', query],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<MemberListItemDto[]>(`/members${toQueryString(query)}`);
      return { items: res.data, meta: res.meta };
    },
  });
}

export function useMemberProfile(id: string | undefined) {
  return useQuery({
    queryKey: ['member', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const res = await apiRequest<MemberProfileDto>(`/members/${id}`);
      return res.data;
    },
  });
}

export function useCreateMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateMemberInput) =>
      apiRequest<MemberListItemDto>('/members', { method: 'POST', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['members'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useUpdateMember(memberId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateMemberInput) =>
      apiRequest<MemberListItemDto>(`/members/${memberId}`, { method: 'PATCH', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['members'] });
      void qc.invalidateQueries({ queryKey: ['member', memberId] });
      void qc.invalidateQueries({ queryKey: ['memberships'] });
    },
  });
}

export function useUploadMemberPhoto(memberId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append('photo', file);
      return apiRequest<{ profilePhotoUrl: string }>(`/members/${memberId}/photo`, {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['members'] });
      void qc.invalidateQueries({ queryKey: ['member', memberId] });
    },
  });
}

export function useArchiveMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, archive }: { id: string; archive: boolean }) =>
      apiRequest(`/members/${id}/${archive ? 'archive' : 'restore'}`, { method: 'POST' }),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ['members'] });
      void qc.invalidateQueries({ queryKey: ['member', vars.id] });
      void qc.invalidateQueries({ queryKey: ['memberships'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
