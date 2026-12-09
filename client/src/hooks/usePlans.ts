import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreatePlanInput, PlanStatus, UpdatePlanInput } from '@fitledger/shared';
import { apiRequest } from '@/services/apiClient';
import type { PlanDto } from '@/types/domain';

export function usePlans(status?: PlanStatus) {
  return useQuery({
    queryKey: ['plans', status ?? 'ALL'],
    queryFn: async () => {
      const qs = status ? `?status=${status}` : '';
      const res = await apiRequest<PlanDto[]>(`/plans${qs}`);
      return res.data;
    },
  });
}

export function useCreatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePlanInput) =>
      apiRequest<PlanDto>('/plans', { method: 'POST', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['plans'] });
    },
  });
}

export function useUpdatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdatePlanInput }) =>
      apiRequest<PlanDto>(`/plans/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['plans'] });
    },
  });
}

export function useDeletePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<{ deleted: boolean }>(`/plans/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['plans'] });
    },
  });
}
