import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Download, Printer } from 'lucide-react';
import { toast } from 'sonner';
import {
  formatCurrency,
  formatDateIN,
  formatDateTimeIN,
  formatPhoneDisplay,
  PAYMENT_METHODS,
  recordPaymentSchema,
  refundPaymentSchema,
  type RecordPaymentInput,
  type RefundPaymentInput,
} from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import {
  useOutstandingMemberships,
  usePaymentReceipt,
  useRecordPayment,
  useRecordRefund,
} from '@/hooks/usePayments';
import { apiDownloadFile, ApiClientError } from '@/services/apiClient';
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
import { Skeleton } from '@/components/shared/LoadingSkeleton';
import { StatusBadge } from '@/components/shared/StatusBadge';

export function RecordPaymentDialog({
  open,
  onOpenChange,
  defaultMembershipId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultMembershipId?: string;
}) {
  const { gym } = useAuth();
  const { data: outstanding = [], isLoading: loadingDues } = useOutstandingMemberships(open);
  const recordMutation = useRecordPayment();
  const [serverError, setServerError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RecordPaymentInput>({
    resolver: zodResolver(recordPaymentSchema),
    defaultValues: {
      membershipId: '',
      amount: 0,
      paymentMethod: 'UPI',
      status: 'COMPLETED',
      transactionReference: '',
      notes: '',
    },
  });

  const selectedMsId = watch('membershipId');
  const selectedMs = useMemo(
    () => outstanding.find((m) => m.id === selectedMsId),
    [outstanding, selectedMsId],
  );

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    setIdempotencyKey(crypto.randomUUID());
    const preferred =
      (defaultMembershipId && outstanding.find((m) => m.id === defaultMembershipId)) ||
      outstanding[0];
    reset({
      membershipId: preferred?.id ?? '',
      amount: preferred?.outstandingBalance ?? 0,
      paymentMethod: 'UPI',
      status: 'COMPLETED',
      transactionReference: '',
      notes: '',
    });
  }, [open, defaultMembershipId, outstanding, reset]);

  const handleMembershipChange = (msId: string) => {
    setValue('membershipId', msId);
    const found = outstanding.find((m) => m.id === msId);
    if (found) {
      setValue('amount', found.outstandingBalance);
    }
  };

  const onSubmit = async (values: RecordPaymentInput) => {
    setServerError(null);
    try {
      await recordMutation.mutateAsync({ ...values, idempotencyKey });
      toast.success('Payment recorded successfully');
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to record payment';
      setServerError(msg);
      toast.error(msg);
    }
  };

  const pending = isSubmitting || recordMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidthClass="max-w-lg">
        <DialogHeader>
          <DialogTitle>Record Payment</DialogTitle>
          <DialogDescription>
            Collect a full, partial, or pending payment against an open membership balance.
          </DialogDescription>
        </DialogHeader>

        {loadingDues ? (
          <Skeleton className="h-44 w-full" />
        ) : outstanding.length === 0 ? (
          <div className="py-6 text-center text-sm text-ink-muted">
            All active memberships are currently paid in full.
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {serverError ? (
              <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
                {serverError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="payMembership">Member & Plan *</Label>
              <Select
                id="payMembership"
                value={selectedMsId}
                onChange={(e) => handleMembershipChange(e.target.value)}
              >
                {outstanding.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.member.fullName} ({m.member.memberCode}) — {m.planNameSnapshot} (Due:{' '}
                    {formatCurrency(m.outstandingBalance, gym?.currency)})
                  </option>
                ))}
              </Select>
              {errors.membershipId ? (
                <p className="text-xs text-tone-danger-fg">{errors.membershipId.message}</p>
              ) : null}
            </div>

            {selectedMs ? (
              <div className="rounded-lg bg-surface-subtle border border-line px-3.5 py-2.5 flex items-center justify-between text-xs tabular-nums">
                <span>
                  Plan Total: <strong>{formatCurrency(selectedMs.finalAmount, gym?.currency)}</strong>
                </span>
                <span>
                  Paid: <strong>{formatCurrency(selectedMs.paidAmount, gym?.currency)}</strong>
                </span>
                <span className="text-tone-warning-fg">
                  Balance: <strong>{formatCurrency(selectedMs.outstandingBalance, gym?.currency)}</strong>
                </span>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="payAmount">Amount (₹) *</Label>
                <Input
                  id="payAmount"
                  type="number"
                  min={1}
                  step="0.01"
                  {...register('amount', { valueAsNumber: true })}
                />
                {errors.amount ? (
                  <p className="text-xs text-tone-danger-fg">{errors.amount.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payMethod">Method *</Label>
                <Select id="payMethod" {...register('paymentMethod')}>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m.replaceAll('_', ' ')}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="payStatus">Entry Status</Label>
                <Select id="payStatus" {...register('status')}>
                  <option value="COMPLETED">Completed (Received)</option>
                  <option value="PENDING">Pending (Awaiting Clearance)</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="payRef">Reference / UTR</Label>
                <Input
                  id="payRef"
                  placeholder="UPI / Cheque / UTR"
                  {...register('transactionReference')}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="payNotes">Notes</Label>
              <Textarea id="payNotes" placeholder="Optional receipt note..." {...register('notes')} />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? 'Recording...' : 'Record Payment'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function RefundPaymentDialog({
  open,
  onOpenChange,
  membershipId,
  memberName,
  maxRefundable,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  membershipId: string;
  memberName: string;
  maxRefundable: number;
}) {
  const { gym } = useAuth();
  const refundMutation = useRecordRefund();
  const [serverError, setServerError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RefundPaymentInput>({
    resolver: zodResolver(refundPaymentSchema),
    defaultValues: {
      membershipId,
      amount: maxRefundable,
      paymentMethod: 'UPI',
      transactionReference: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (open) {
      setServerError(null);
      setIdempotencyKey(crypto.randomUUID());
      reset({
        membershipId,
        amount: maxRefundable,
        paymentMethod: 'UPI',
        transactionReference: '',
        notes: '',
      });
    }
  }, [open, membershipId, maxRefundable, reset]);

  const onSubmit = async (values: RefundPaymentInput) => {
    setServerError(null);
    try {
      await refundMutation.mutateAsync({ ...values, idempotencyKey });
      toast.success('Refund entry recorded');
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to record refund';
      setServerError(msg);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidthClass="max-w-md">
        <DialogHeader>
          <DialogTitle>Record Refund</DialogTitle>
          <DialogDescription>
            Creates an immutable refund voucher for {memberName} (Max refundable:{' '}
            {formatCurrency(maxRefundable, gym?.currency)}).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError ? (
            <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3 py-2 text-sm text-tone-danger-fg">
              {serverError}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="refundAmt">Refund Amount (₹) *</Label>
              <Input
                id="refundAmt"
                type="number"
                min={1}
                step="0.01"
                {...register('amount', { valueAsNumber: true })}
              />
              {errors.amount ? <p className="text-xs text-tone-danger-fg">{errors.amount.message}</p> : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refundMethod">Method</Label>
              <Select id="refundMethod" {...register('paymentMethod')}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m.replaceAll('_', ' ')}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <Input placeholder="Reference / UTR (Optional)" {...register('transactionReference')} />
          <Textarea placeholder="Reason for refund..." {...register('notes')} />

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="destructive" type="submit" disabled={isSubmitting || refundMutation.isPending}>
              {refundMutation.isPending ? 'Recording...' : 'Record Refund'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PrintableReceiptModal({
  paymentId,
  onClose,
}: {
  paymentId: string | null;
  onClose: () => void;
}) {
  const { data, isLoading } = usePaymentReceipt(paymentId);
  const [downloading, setDownloading] = useState(false);

  const handleDownloadPdf = async () => {
    if (!paymentId || !data) return;
    setDownloading(true);
    try {
      await apiDownloadFile(
        `/payments/${paymentId}/receipt.pdf`,
        `gympulse-receipt-${data.payment.receiptNumber}.pdf`,
      );
    } catch {
      toast.error('Failed to download PDF receipt');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dialog open={Boolean(paymentId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent maxWidthClass="max-w-xl">
        <DialogHeader className="no-print">
          <DialogTitle>Payment Receipt</DialogTitle>
          <DialogDescription>Print or download a PDF copy for your member.</DialogDescription>
        </DialogHeader>

        {isLoading || !data ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <div className="space-y-5 rounded-lg border border-line bg-surface p-5 sm:p-6 print:border-[#E5E7EB] print:bg-white print:text-[#111827]">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between border-b border-line pb-4">
              <div>
                <h3 className="text-lg font-bold text-ink">{data.gym.name}</h3>
                <p className="text-xs text-ink-muted">
                  {[data.gym.addressLine1, data.gym.city, data.gym.state, data.gym.postalCode]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {data.gym.gstNumber ? (
                  <p className="text-xs text-ink-muted mt-0.5">GSTIN: {data.gym.gstNumber}</p>
                ) : null}
              </div>
              <div className="sm:text-right">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  {data.payment.type === 'REFUND' ? 'Refund Voucher' : 'Receipt'}
                </p>
                <p className="text-base font-semibold text-ink tabular-nums">
                  {data.payment.receiptNumber}
                </p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {formatDateTimeIN(data.payment.paymentDate, data.gym.timezone)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
              <div>
                <p className="text-xs text-ink-muted">Billed To</p>
                <p className="font-semibold text-ink">
                  {data.member.fullName} ({data.member.memberCode})
                </p>
                <p className="text-xs text-ink-body tabular-nums">
                  {formatPhoneDisplay(data.member.phone)}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs text-ink-muted">Payment Details</p>
                <p className="font-medium text-ink">
                  {data.payment.paymentMethod.replaceAll('_', ' ')}
                </p>
                {data.payment.transactionReference ? (
                  <p className="text-xs text-ink-muted">Ref: {data.payment.transactionReference}</p>
                ) : null}
              </div>
            </div>

            <div className="rounded-lg border border-line overflow-hidden">
              <div className="flex items-center justify-between bg-surface-subtle px-4 py-2 text-xs font-medium text-ink-muted">
                <span>Description</span>
                <span>Amount</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-ink">{data.membership.planName} Plan</p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {formatDateIN(data.membership.startDate)} → {formatDateIN(data.membership.expiryDate)}
                  </p>
                </div>
                <span className="font-semibold text-ink tabular-nums">
                  {data.payment.type === 'REFUND' ? '−' : ''}
                  {formatCurrency(data.payment.amount, data.gym.currency)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1 text-xs text-ink-body items-end tabular-nums">
              <span>
                Plan Payable: {formatCurrency(data.membership.finalAmount, data.gym.currency)}
              </span>
              <span>
                Total Paid to Date: {formatCurrency(data.membership.paidAmount, data.gym.currency)}
              </span>
              <div className="flex items-center gap-2 pt-1">
                <span className="font-semibold text-sm text-ink">
                  Balance Due:{' '}
                  {formatCurrency(data.membership.outstandingBalance, data.gym.currency)}
                </span>
                <StatusBadge status={data.membership.paymentStatus} />
              </div>
            </div>

            <p className="text-[11px] text-center text-ink-subtle pt-2 border-t border-line-subtle">
              Recorded by {data.payment.recordedByName} • GymPulse Gym Management
            </p>
          </div>
        )}

        <DialogFooter className="no-print">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button variant="outline" onClick={() => window.print()} disabled={!data}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
          <Button onClick={() => void handleDownloadPdf()} disabled={!data || downloading}>
            <Download className="h-4 w-4" />
            {downloading ? 'Preparing PDF...' : 'Download PDF'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
