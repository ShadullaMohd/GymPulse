import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  addDaysToCalendar,
  assignMembershipSchema,
  calculatePlanExpiryDate,
  extendMembershipSchema,
  formatCurrency,
  formatDateIN,
  getTodayInTimezone,
  PAYMENT_METHODS,
  renewMembershipSchema,
  roundMoney,
  upgradeMembershipSchema,
  type AssignMembershipInput,
  type ExtendMembershipInput,
  type RenewMembershipInput,
  type UpgradeMembershipInput,
} from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import { usePlans } from '@/hooks/usePlans';
import {
  useAssignMembership,
  useCancelMembership,
  useExtendMembership,
  useRenewMembership,
  useUpgradeMembership,
} from '@/hooks/useMemberships';
import { ApiClientError } from '@/services/apiClient';
import type { MembershipDto } from '@/types/domain';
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

interface AssignMembershipDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberId: string;
  memberName: string;
}

export function AssignMembershipDialog({
  open,
  onOpenChange,
  memberId,
  memberName,
}: AssignMembershipDialogProps) {
  const { gym } = useAuth();
  const { data: plans = [] } = usePlans('ACTIVE');
  const assignMutation = useAssignMembership();
  const [serverError, setServerError] = useState<string | null>(null);
  const todayIso = getTodayInTimezone(gym?.timezone || 'Asia/Kolkata');

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AssignMembershipInput>({
    resolver: zodResolver(assignMembershipSchema),
    defaultValues: {
      memberId,
      planId: '',
      startDate: todayIso,
      expiryDate: todayIso,
      discountAmount: 0,
      initialPaymentAmount: 0,
      initialPaymentMethod: 'UPI',
      transactionReference: '',
      notes: '',
    },
  });

  const selectedPlanId = watch('planId');
  const startDate = watch('startDate');
  const discountAmount = watch('discountAmount') || 0;

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId),
    [plans, selectedPlanId],
  );

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    const firstPlan = plans[0];
    const start = todayIso;
    const expiry = firstPlan
      ? calculatePlanExpiryDate(start, firstPlan.durationValue, firstPlan.durationUnit)
      : start;
    reset({
      memberId,
      planId: firstPlan?.id ?? '',
      startDate: start,
      expiryDate: expiry,
      discountAmount: 0,
      initialPaymentAmount: firstPlan?.price ?? 0,
      initialPaymentMethod: 'UPI',
      transactionReference: '',
      notes: '',
    });
  }, [open, memberId, plans, reset, todayIso]);

  useEffect(() => {
    if (!selectedPlan || !startDate) return;
    try {
      const calcExpiry = calculatePlanExpiryDate(
        startDate,
        selectedPlan.durationValue,
        selectedPlan.durationUnit,
      );
      setValue('expiryDate', calcExpiry);
    } catch {
      // ignore invalid partial date input while typing
    }
  }, [selectedPlan, startDate, setValue]);

  const finalAmount = selectedPlan
    ? Math.max(0, roundMoney(selectedPlan.price - (Number(discountAmount) || 0)))
    : 0;

  const onSubmit = async (values: AssignMembershipInput) => {
    setServerError(null);
    try {
      await assignMutation.mutateAsync({
        ...values,
        discountAmount: Number.isFinite(values.discountAmount) ? values.discountAmount : 0,
        initialPaymentAmount:
          values.initialPaymentAmount && values.initialPaymentAmount > 0
            ? values.initialPaymentAmount
            : undefined,
      });
      toast.success(`Membership assigned to ${memberName}`);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to assign membership';
      setServerError(msg);
      toast.error(msg);
    }
  };

  const pending = isSubmitting || assignMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidthClass="max-w-lg">
        <DialogHeader>
          <DialogTitle>Assign Membership</DialogTitle>
          <DialogDescription>Select a plan and optionally collect initial payment for {memberName}.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? (
            <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
              {serverError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="assignPlan">Membership Plan *</Label>
            <Select id="assignPlan" {...register('planId')}>
              <option value="">Select plan</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} ({plan.durationLabel}) — {formatCurrency(plan.price, gym?.currency)}
                </option>
              ))}
            </Select>
            {errors.planId ? <p className="text-xs text-tone-danger-fg">{errors.planId.message}</p> : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="assignStart">Start Date *</Label>
              <Input id="assignStart" type="date" {...register('startDate')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="assignExpiry">Expiry Date *</Label>
              <Input id="assignExpiry" type="date" {...register('expiryDate')} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="assignDiscount">Discount (₹)</Label>
              <Input
                id="assignDiscount"
                type="number"
                min={0}
                {...register('discountAmount', { valueAsNumber: true })}
              />
            </div>
            <div className="rounded-lg border border-line bg-surface-subtle px-3 py-2 flex flex-col justify-center">
              <span className="text-[11px] uppercase tracking-wider text-ink-muted">
                Final Payable
              </span>
              <span className="text-base font-semibold text-ink tabular-nums">
                {formatCurrency(finalAmount, gym?.currency)}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-line p-3.5 space-y-3 bg-surface-subtle">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Initial Payment (Optional — leave 0 for Unpaid)
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="assignPayAmt">Amount Paid (₹)</Label>
                <Input
                  id="assignPayAmt"
                  type="number"
                  min={0}
                  {...register('initialPaymentAmount', { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="assignPayMethod">Payment Method</Label>
                <Select id="assignPayMethod" {...register('initialPaymentMethod')}>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m.replaceAll('_', ' ')}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="assignRef">Transaction Ref / UTR (Optional)</Label>
              <Input id="assignRef" placeholder="UPI Ref / Bank UTR" {...register('transactionReference')} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="assignNotes">Notes</Label>
            <Textarea id="assignNotes" placeholder="Optional membership notes..." {...register('notes')} />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Assigning...' : 'Assign Membership'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface RenewMembershipDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  membership: MembershipDto;
  memberName: string;
}

export function RenewMembershipDialog({
  open,
  onOpenChange,
  membership,
  memberName,
}: RenewMembershipDialogProps) {
  const { gym } = useAuth();
  const { data: plans = [] } = usePlans('ACTIVE');
  const renewMutation = useRenewMembership();
  const [serverError, setServerError] = useState<string | null>(null);
  const todayIso = getTodayInTimezone(gym?.timezone || 'Asia/Kolkata');

  const defaultStart = useMemo(() => {
    const dayAfter = addDaysToCalendar(membership.expiryDate, 1);
    return dayAfter > todayIso ? dayAfter : todayIso;
  }, [membership.expiryDate, todayIso]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { isSubmitting },
  } = useForm<RenewMembershipInput>({
    resolver: zodResolver(renewMembershipSchema),
    defaultValues: {
      planId: membership.planId,
      startDate: defaultStart,
      expiryDate: defaultStart,
      discountAmount: 0,
      initialPaymentAmount: 0,
      initialPaymentMethod: 'UPI',
      transactionReference: '',
      notes: '',
    },
  });

  const selectedPlanId = watch('planId');
  const startDate = watch('startDate');
  const discountAmount = watch('discountAmount') || 0;
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0];

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    const plan = plans.find((p) => p.id === membership.planId) ?? plans[0];
    const expiry = plan
      ? calculatePlanExpiryDate(defaultStart, plan.durationValue, plan.durationUnit)
      : defaultStart;
    reset({
      planId: plan?.id ?? membership.planId,
      startDate: defaultStart,
      expiryDate: expiry,
      discountAmount: 0,
      initialPaymentAmount: plan?.price ?? 0,
      initialPaymentMethod: 'UPI',
      transactionReference: '',
      notes: '',
    });
  }, [open, membership.planId, plans, defaultStart, reset]);

  useEffect(() => {
    if (!selectedPlan || !startDate) return;
    try {
      setValue(
        'expiryDate',
        calculatePlanExpiryDate(startDate, selectedPlan.durationValue, selectedPlan.durationUnit),
      );
    } catch {
      // ignore partial input
    }
  }, [selectedPlan, startDate, setValue]);

  const finalAmount = selectedPlan
    ? Math.max(0, roundMoney(selectedPlan.price - (Number(discountAmount) || 0)))
    : 0;

  const onSubmit = async (values: RenewMembershipInput) => {
    setServerError(null);
    try {
      await renewMutation.mutateAsync({
        id: membership.id,
        input: {
          ...values,
          discountAmount: Number.isFinite(values.discountAmount) ? values.discountAmount : 0,
          initialPaymentAmount:
            values.initialPaymentAmount && values.initialPaymentAmount > 0
              ? values.initialPaymentAmount
              : undefined,
        },
      });
      toast.success(`Membership renewed for ${memberName}`);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to renew membership';
      setServerError(msg);
      toast.error(msg);
    }
  };

  const pending = isSubmitting || renewMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidthClass="max-w-lg">
        <DialogHeader>
          <DialogTitle>Renew Membership</DialogTitle>
          <DialogDescription>
            Previous {membership.planNameSnapshot} ends on {formatDateIN(membership.expiryDate)}.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? (
            <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
              {serverError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="renewPlan">Plan</Label>
            <Select id="renewPlan" {...register('planId')}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.durationLabel}) — {formatCurrency(p.price, gym?.currency)}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="renewStart">Start Date</Label>
              <Input id="renewStart" type="date" {...register('startDate')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="renewExpiry">Expiry Date</Label>
              <Input id="renewExpiry" type="date" {...register('expiryDate')} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="renewDiscount">Discount (₹)</Label>
              <Input
                id="renewDiscount"
                type="number"
                min={0}
                {...register('discountAmount', { valueAsNumber: true })}
              />
            </div>
            <div className="rounded-lg border border-line bg-surface-subtle px-3 py-2 flex flex-col justify-center">
              <span className="text-[11px] uppercase tracking-wider text-ink-muted">
                Final Payable
              </span>
              <span className="text-base font-semibold text-ink tabular-nums">
                {formatCurrency(finalAmount, gym?.currency)}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-line p-3.5 space-y-3 bg-surface-subtle">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Payment Collection (Optional)
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="renewPayAmt">Amount Paid (₹)</Label>
                <Input
                  id="renewPayAmt"
                  type="number"
                  min={0}
                  {...register('initialPaymentAmount', { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="renewPayMethod">Method</Label>
                <Select id="renewPayMethod" {...register('initialPaymentMethod')}>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m.replaceAll('_', ' ')}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <Input placeholder="Transaction Reference (Optional)" {...register('transactionReference')} />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Renewing...' : 'Confirm Renewal'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ExtendMembershipDialog({
  open,
  onOpenChange,
  membership,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  membership: MembershipDto;
}) {
  const extendMutation = useExtendMembership();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExtendMembershipInput>({
    resolver: zodResolver(extendMembershipSchema),
    defaultValues: { extraDays: 7, notes: '' },
  });

  useEffect(() => {
    if (open) {
      setServerError(null);
      reset({ extraDays: 7, notes: '' });
    }
  }, [open, reset]);

  const onSubmit = async (values: ExtendMembershipInput) => {
    setServerError(null);
    try {
      await extendMutation.mutateAsync({ id: membership.id, input: values });
      toast.success(`Membership extended by ${values.extraDays} days`);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to extend membership';
      setServerError(msg);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidthClass="max-w-md">
        <DialogHeader>
          <DialogTitle>Extend Membership</DialogTitle>
          <DialogDescription>
            Current expiry: {formatDateIN(membership.expiryDate)}. Add grace or freeze-compensation
            days.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError ? (
            <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3 py-2 text-sm text-tone-danger-fg">
              {serverError}
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="extraDays">Extra Days *</Label>
            <Input
              id="extraDays"
              type="number"
              min={1}
              max={365}
              {...register('extraDays', { valueAsNumber: true })}
            />
            {errors.extraDays ? (
              <p className="text-xs text-tone-danger-fg">{errors.extraDays.message}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="extendNotes">Reason / Notes</Label>
            <Textarea id="extendNotes" placeholder="e.g. Travel freeze compensation" {...register('notes')} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || extendMutation.isPending}>
              {extendMutation.isPending ? 'Extending...' : 'Extend Membership'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UpgradeMembershipDialog({
  open,
  onOpenChange,
  membership,
  memberName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  membership: MembershipDto;
  memberName: string;
}) {
  const { gym } = useAuth();
  const { data: plans = [] } = usePlans('ACTIVE');
  const upgradeMutation = useUpgradeMembership();
  const [serverError, setServerError] = useState<string | null>(null);
  const todayIso = getTodayInTimezone(gym?.timezone || 'Asia/Kolkata');

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { isSubmitting },
  } = useForm<UpgradeMembershipInput>({
    resolver: zodResolver(upgradeMembershipSchema),
    defaultValues: {
      newPlanId: '',
      startDate: todayIso,
      expiryDate: todayIso,
      discountAmount: 0,
      initialPaymentAmount: 0,
      initialPaymentMethod: 'UPI',
      notes: '',
    },
  });

  const newPlanId = watch('newPlanId');
  const startDate = watch('startDate');
  const discountAmount = watch('discountAmount') || 0;
  const selectedPlan = plans.find((p) => p.id === newPlanId);

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    const otherPlan = plans.find((p) => p.id !== membership.planId) ?? plans[0];
    const expiry = otherPlan
      ? calculatePlanExpiryDate(todayIso, otherPlan.durationValue, otherPlan.durationUnit)
      : todayIso;
    reset({
      newPlanId: otherPlan?.id ?? '',
      startDate: todayIso,
      expiryDate: expiry,
      discountAmount: 0,
      initialPaymentAmount: otherPlan?.price ?? 0,
      initialPaymentMethod: 'UPI',
      notes: '',
    });
  }, [open, membership.planId, plans, reset, todayIso]);

  useEffect(() => {
    if (!selectedPlan || !startDate) return;
    try {
      setValue(
        'expiryDate',
        calculatePlanExpiryDate(startDate, selectedPlan.durationValue, selectedPlan.durationUnit),
      );
    } catch {
      // ignore
    }
  }, [selectedPlan, startDate, setValue]);

  const finalAmount = selectedPlan
    ? Math.max(0, roundMoney(selectedPlan.price - (Number(discountAmount) || 0)))
    : 0;

  const onSubmit = async (values: UpgradeMembershipInput) => {
    setServerError(null);
    try {
      await upgradeMutation.mutateAsync({
        id: membership.id,
        input: {
          ...values,
          discountAmount: Number.isFinite(values.discountAmount) ? values.discountAmount : 0,
          initialPaymentAmount:
            values.initialPaymentAmount && values.initialPaymentAmount > 0
              ? values.initialPaymentAmount
              : undefined,
        },
      });
      toast.success(`Plan upgraded for ${memberName}`);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to upgrade plan';
      setServerError(msg);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidthClass="max-w-lg">
        <DialogHeader>
          <DialogTitle>Upgrade / Change Plan</DialogTitle>
          <DialogDescription>
            Transitions current {membership.planNameSnapshot} plan to a new plan for {memberName}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError ? (
            <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3 py-2 text-sm text-tone-danger-fg">
              {serverError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="upgradePlan">New Plan</Label>
            <Select id="upgradePlan" {...register('newPlanId')}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.durationLabel}) — {formatCurrency(p.price, gym?.currency)}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="upgradeStart">Effective Date</Label>
              <Input id="upgradeStart" type="date" {...register('startDate')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="upgradeExpiry">New Expiry</Label>
              <Input id="upgradeExpiry" type="date" {...register('expiryDate')} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="upgradeDiscount">Discount / Credit (₹)</Label>
              <Input
                id="upgradeDiscount"
                type="number"
                min={0}
                {...register('discountAmount', { valueAsNumber: true })}
              />
            </div>
            <div className="rounded-lg border border-line bg-surface-subtle px-3 py-2 flex flex-col justify-center">
              <span className="text-[11px] uppercase tracking-wider text-ink-muted">
                Final Payable
              </span>
              <span className="text-base font-semibold text-ink tabular-nums">
                {formatCurrency(finalAmount, gym?.currency)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="upgradePay">Initial Payment (₹)</Label>
              <Input
                id="upgradePay"
                type="number"
                min={0}
                {...register('initialPaymentAmount', { valueAsNumber: true })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="upgradeMethod">Method</Label>
              <Select id="upgradeMethod" {...register('initialPaymentMethod')}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m.replaceAll('_', ' ')}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || upgradeMutation.isPending}>
              {upgradeMutation.isPending ? 'Upgrading...' : 'Confirm Upgrade'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CancelMembershipDialog({
  open,
  onOpenChange,
  membership,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  membership: MembershipDto;
}) {
  const cancelMutation = useCancelMembership();
  const [reason, setReason] = useState('');

  const handleCancel = async () => {
    try {
      await cancelMutation.mutateAsync({ id: membership.id, input: { reason } });
      toast.success('Membership cancelled');
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to cancel membership');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidthClass="max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel Membership</DialogTitle>
          <DialogDescription>
            This cancels the {membership.planNameSnapshot} plan while preserving all recorded
            financial history.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="cancelReason">Reason (Optional)</Label>
          <Textarea
            id="cancelReason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for cancellation..."
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Keep Active
          </Button>
          <Button
            variant="destructive"
            onClick={() => void handleCancel()}
            disabled={cancelMutation.isPending}
          >
            {cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancel'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
