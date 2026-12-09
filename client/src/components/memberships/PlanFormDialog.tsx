import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  createPlanSchema,
  DURATION_UNITS,
  PLAN_STATUSES,
  type CreatePlanInput,
} from '@fitledger/shared';
import { useCreatePlan, useUpdatePlan } from '@/hooks/usePlans';
import { ApiClientError } from '@/services/apiClient';
import type { PlanDto } from '@/types/domain';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

interface PlanFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingPlan?: PlanDto;
}

export function PlanFormDialog({ open, onOpenChange, existingPlan }: PlanFormDialogProps) {
  const isEdit = Boolean(existingPlan);
  const createMutation = useCreatePlan();
  const updateMutation = useUpdatePlan();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreatePlanInput>({
    resolver: zodResolver(createPlanSchema),
    defaultValues: {
      name: '',
      durationValue: 1,
      durationUnit: 'MONTHS',
      price: 1500,
      description: '',
      status: 'ACTIVE',
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    if (existingPlan) {
      reset({
        name: existingPlan.name,
        durationValue: existingPlan.durationValue,
        durationUnit: existingPlan.durationUnit,
        price: existingPlan.price,
        description: existingPlan.description ?? '',
        status: existingPlan.status,
      });
    } else {
      reset({
        name: '',
        durationValue: 1,
        durationUnit: 'MONTHS',
        price: 1500,
        description: '',
        status: 'ACTIVE',
      });
    }
  }, [open, existingPlan, reset]);

  const onSubmit = async (values: CreatePlanInput) => {
    setServerError(null);
    try {
      if (isEdit && existingPlan) {
        await updateMutation.mutateAsync({ id: existingPlan.id, input: values });
        toast.success('Membership plan updated');
      } else {
        await createMutation.mutateAsync(values);
        toast.success('Membership plan created');
      }
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to save plan';
      setServerError(msg);
      toast.error(msg);
    }
  };

  const pending = isSubmitting || createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidthClass="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Membership Plan' : 'Create Membership Plan'}</DialogTitle>
          <DialogDescription>
            Existing member subscriptions keep their original price and name snapshots.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? (
            <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
              {serverError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="planName">Plan Name *</Label>
            <Input id="planName" placeholder="e.g. Transformation 90 Days" {...register('name')} />
            {errors.name ? <p className="text-xs text-tone-danger-fg">{errors.name.message}</p> : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="durationValue">Duration *</Label>
              <Input
                id="durationValue"
                type="number"
                min={1}
                {...register('durationValue', { valueAsNumber: true })}
              />
              {errors.durationValue ? (
                <p className="text-xs text-tone-danger-fg">{errors.durationValue.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="durationUnit">Unit *</Label>
              <Select id="durationUnit" {...register('durationUnit')}>
                {DURATION_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="price">Price (₹) *</Label>
              <Input
                id="price"
                type="number"
                min={0}
                step="1"
                {...register('price', { valueAsNumber: true })}
              />
              {errors.price ? (
                <p className="text-xs text-tone-danger-fg">{errors.price.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="status">Status</Label>
              <Select id="status" {...register('status')}>
                {PLAN_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder="What's included in this plan..."
              {...register('description')}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving...' : isEdit ? 'Save Plan' : 'Create Plan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
