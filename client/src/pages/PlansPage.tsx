import { useState } from 'react';
import { Edit3, Layers, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatCurrency } from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useDeletePlan, usePlans, useUpdatePlan } from '@/hooks/usePlans';
import { ApiClientError } from '@/services/apiClient';
import type { PlanDto } from '@/types/domain';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { PlanFormDialog } from '@/components/memberships/PlanFormDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/shared/LoadingSkeleton';

export function PlansPage() {
  const { gym } = useAuth();
  const { data: plans = [], isLoading } = usePlans();
  const updatePlan = useUpdatePlan();
  const deletePlan = useDeletePlan();

  const [createOpen, setCreateOpen] = useState(false);
  const [editPlan, setEditPlan] = useState<PlanDto | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<PlanDto | null>(null);

  const toggleStatus = async (plan: PlanDto) => {
    try {
      const next = plan.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      await updatePlan.mutateAsync({ id: plan.id, input: { status: next } });
      toast.success(`Plan ${next === 'ACTIVE' ? 'activated' : 'deactivated'}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update plan');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Membership Plans"
        description="Configure standard durations and custom plans for your gym."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Plan
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No membership plans yet"
          description="Create Monthly, Quarterly, Annual, or custom PT plans to start assigning memberships."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Create First Plan
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {plans.map((plan) => (
            <Card
              key={plan.id}
              className="relative overflow-hidden flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-brand-soft-border"
            >
              <div
                aria-hidden="true"
                className={`h-[3px] w-full ${
                  plan.status === 'ACTIVE'
                    ? 'bg-gradient-to-r from-brand via-accent to-transparent'
                    : 'bg-line'
                }`}
              />
              <CardContent className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-ink">{plan.name}</h3>
                    <p className="text-xs text-ink-muted capitalize">{plan.durationLabel}</p>
                  </div>
                  <StatusBadge status={plan.status} />
                </div>

                <p className="font-display text-2xl font-bold text-ink tabular-nums tracking-tight">
                  {formatCurrency(plan.price, gym?.currency)}
                </p>

                <p className="text-xs text-ink-muted min-h-[32px]">
                  {plan.description || 'No description provided'}
                </p>

                <div className="flex items-center justify-between border-t border-line-subtle pt-3 text-xs text-ink-muted">
                  <span className="tabular-nums">
                    {plan.activeMembershipsCount ?? 0} active members
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void toggleStatus(plan)}
                    >
                      {plan.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Edit plan"
                      onClick={() => setEditPlan(plan)}
                    >
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Delete plan"
                      onClick={() => setDeleteTarget(plan)}
                    >
                      <Trash2 className="h-4 w-4 text-tone-danger-fg" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <PlanFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      <PlanFormDialog
        open={Boolean(editPlan)}
        onOpenChange={(open) => !open && setEditPlan(undefined)}
        existingPlan={editPlan}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Membership Plan"
        description={`Delete "${deleteTarget?.name}"? Plans with existing member subscriptions cannot be deleted and should be disabled instead.`}
        confirmLabel="Delete"
        isPending={deletePlan.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await deletePlan.mutateAsync(deleteTarget.id);
            toast.success('Plan deleted');
            setDeleteTarget(null);
          } catch (err) {
            toast.error(err instanceof ApiClientError ? err.message : 'Unable to delete plan');
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
