import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  IndianRupee,
  Plus,
  Receipt,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  formatCurrency,
  formatDateTimeIN,
  formatPhoneDisplay,
  PAYMENT_METHODS,
} from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import {
  useOutstandingMemberships,
  usePayments,
  useSettlePayment,
  type OutstandingMembershipDto,
} from '@/hooks/usePayments';
import { ApiClientError } from '@/services/apiClient';
import type { PaymentDto } from '@/types/domain';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
import { DataTable, type DataColumn } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { KpiCard } from '@/components/shared/KpiCard';
import {
  PrintableReceiptModal,
  RecordPaymentDialog,
  RefundPaymentDialog,
} from '@/components/payments/PaymentDialogs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function PaymentsPage() {
  const { gym } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState<'ledger' | 'dues'>('ledger');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [recordOpen, setRecordOpen] = useState(false);
  const [defaultMembershipId, setDefaultMembershipId] = useState<string | undefined>();
  const [receiptPaymentId, setReceiptPaymentId] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<{
    membershipId: string;
    memberName: string;
    maxRefundable: number;
  } | null>(null);

  const settleMutation = useSettlePayment();

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      setDefaultMembershipId(searchParams.get('membershipId') ?? undefined);
      setRecordOpen(true);
      searchParams.delete('action');
      searchParams.delete('membershipId');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = usePayments({
    search: debouncedSearch || undefined,
    paymentMethod: (paymentMethod || undefined) as never,
    type: (type || undefined) as never,
    status: (status || undefined) as never,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    page,
    pageSize: 15,
  });

  const { data: outstanding = [], isLoading: loadingDues } = useOutstandingMemberships();

  const handleSettle = async (paymentId: string) => {
    try {
      await settleMutation.mutateAsync({ id: paymentId, input: {} });
      toast.success('Pending payment marked completed');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to settle payment');
    }
  };

  const ledgerColumns: DataColumn<PaymentDto>[] = [
    {
      key: 'receipt',
      header: 'Receipt',
      render: (p) => (
        <div>
          <p className="font-medium text-ink tabular-nums">{p.receiptNumber}</p>
          <p className="text-xs text-ink-muted tabular-nums">
            {formatDateTimeIN(p.paymentDate, gym?.timezone)}
          </p>
        </div>
      ),
    },
    {
      key: 'member',
      header: 'Member',
      render: (p) => (
        <div>
          <p className="font-medium text-ink">{p.member?.fullName}</p>
          <p className="text-xs text-ink-muted tabular-nums">{p.member?.memberCode}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      render: (p) => (
        <span className="text-sm text-ink-body">{p.membership?.planNameSnapshot}</span>
      ),
    },
    {
      key: 'method',
      header: 'Method',
      render: (p) => (
        <div>
          <p className="text-sm text-ink">{p.paymentMethod.replaceAll('_', ' ')}</p>
          {p.transactionReference ? (
            <p className="text-xs text-ink-muted truncate max-w-[140px]">
              {p.transactionReference}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (p) => (
        <span
          className={`font-semibold tabular-nums ${
            p.type === 'REFUND' ? 'text-tone-danger-fg' : 'text-ink'
          }`}
        >
          {p.type === 'REFUND' ? '−' : '+'}
          {formatCurrency(p.amount, gym?.currency)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => <StatusBadge status={p.status} />,
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (p) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {p.status === 'PENDING' && p.type === 'PAYMENT' ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleSettle(p.id)}
              disabled={settleMutation.isPending}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-tone-success-fg" />
              Mark Paid
            </Button>
          ) : null}
          {p.type === 'PAYMENT' &&
          p.status === 'COMPLETED' &&
          (p.membership?.paidAmount ?? 0) > 0 ? (
            <Button
              variant="ghost"
              size="icon"
              title="Record Refund"
              onClick={() =>
                setRefundTarget({
                  membershipId: p.membershipId,
                  memberName: p.member?.fullName || 'Member',
                  maxRefundable: p.membership?.paidAmount ?? p.amount,
                })
              }
            >
              <RotateCcw className="h-4 w-4 text-ink-muted" />
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setReceiptPaymentId(p.id)}
          >
            <Receipt className="h-4 w-4" />
            Receipt
          </Button>
        </div>
      ),
    },
  ];

  const duesColumns: DataColumn<OutstandingMembershipDto>[] = [
    {
      key: 'member',
      header: 'Member',
      render: (m) => (
        <div>
          <p className="font-medium text-ink">{m.member.fullName}</p>
          <p className="text-xs text-ink-muted tabular-nums">
            {m.member.memberCode} • {formatPhoneDisplay(m.member.phone)}
          </p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Membership Plan',
      render: (m) => <span className="font-medium text-ink">{m.planNameSnapshot}</span>,
    },
    {
      key: 'paid',
      header: 'Paid / Total',
      render: (m) => (
        <span className="tabular-nums text-sm">
          {formatCurrency(m.paidAmount, gym?.currency)} /{' '}
          {formatCurrency(m.finalAmount, gym?.currency)}
        </span>
      ),
    },
    {
      key: 'balance',
      header: 'Outstanding Due',
      render: (m) => (
        <span className="font-semibold text-tone-warning-fg tabular-nums">
          {formatCurrency(m.outstandingBalance, gym?.currency)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Payment Status',
      render: (m) => <StatusBadge status={m.paymentStatus} />,
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (m) => (
        <Button
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            setDefaultMembershipId(m.id);
            setRecordOpen(true);
          }}
        >
          Collect Payment
        </Button>
      ),
    },
  ];

  const summary = data?.summary;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payments & Receipts"
        description="Immutable payment ledger, partial dues collection, refunds, and receipts."
        actions={
          <Button
            onClick={() => {
              setDefaultMembershipId(undefined);
              setRecordOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Record Payment
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 [&>*:nth-child(3)]:col-span-2 sm:[&>*:nth-child(3)]:col-span-1">
        <KpiCard
          label="Collected (Filtered)"
          value={formatCurrency(summary?.netRevenue ?? 0, gym?.currency)}
          sublabel={
            summary?.totalRefunded
              ? `Refunds: ${formatCurrency(summary.totalRefunded, gym?.currency)}`
              : 'Net of refunds'
          }
          icon={IndianRupee}
          tone="success"
        />
        <KpiCard
          label="Open Member Dues"
          value={formatCurrency(
            outstanding.reduce((s, m) => s + m.outstandingBalance, 0),
            gym?.currency,
          )}
          sublabel={`${outstanding.length} unpaid / partial memberships`}
          icon={IndianRupee}
          tone="warning"
          onClick={() => setTab('dues')}
        />
        <KpiCard
          label="Pending Clearance"
          value={formatCurrency(summary?.pendingAmount ?? 0, gym?.currency)}
          sublabel={`${summary?.pendingCount ?? 0} pending transactions`}
          icon={Receipt}
        />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'ledger' | 'dues')}>
        <TabsList>
          <TabsTrigger value="ledger">Payment Ledger</TabsTrigger>
          <TabsTrigger value="dues">Outstanding Dues ({outstanding.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="ledger" className="space-y-4">
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Receipt no, member name, phone, or UTR..."
                />
              </div>
              <div className="lg:col-span-2">
                <Select
                  value={paymentMethod}
                  onChange={(e) => {
                    setPaymentMethod(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All Methods</option>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m.replaceAll('_', ' ')}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="lg:col-span-2">
                <Select
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Payments & Refunds</option>
                  <option value="PAYMENT">Payments Only</option>
                  <option value="REFUND">Refunds Only</option>
                </Select>
              </div>
              <div className="lg:col-span-2">
                <Input
                  type="date"
                  aria-label="From date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="lg:col-span-2">
                <Input
                  type="date"
                  aria-label="To date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
            {status ? (
              <div className="mt-2">
                <Button variant="link" size="sm" onClick={() => setStatus('')}>
                  Clear status filter
                </Button>
              </div>
            ) : null}
          </Card>

          <DataTable
            rows={data?.items ?? []}
            columns={ledgerColumns}
            keyExtractor={(p) => p.id}
            isLoading={isLoading}
            meta={data?.meta}
            onPageChange={setPage}
            onRowClick={(p) => setReceiptPaymentId(p.id)}
            emptyState={
              <EmptyState
                icon={Receipt}
                title="No payments recorded"
                description="Record your first member payment to issue receipts and track collections."
                action={
                  <Button onClick={() => setRecordOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Record Payment
                  </Button>
                }
              />
            }
            renderMobileCard={(p) => (
              <Card className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink">{p.member?.fullName}</p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      {p.receiptNumber} • {p.paymentMethod.replaceAll('_', ' ')}
                    </p>
                  </div>
                  <span
                    className={`font-semibold tabular-nums ${
                      p.type === 'REFUND' ? 'text-tone-danger-fg' : 'text-ink'
                    }`}
                  >
                    {p.type === 'REFUND' ? '−' : '+'}
                    {formatCurrency(p.amount, gym?.currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-line-subtle">
                  <StatusBadge status={p.status} />
                  <div className="flex items-center gap-2">
                    {p.status === 'PENDING' ? (
                      <Button size="sm" variant="outline" onClick={() => void handleSettle(p.id)}>
                        Mark Paid
                      </Button>
                    ) : null}
                    <Button size="sm" variant="ghost" onClick={() => setReceiptPaymentId(p.id)}>
                      <Receipt className="h-4 w-4" />
                      Receipt
                    </Button>
                  </div>
                </div>
              </Card>
            )}
          />
        </TabsContent>

        <TabsContent value="dues">
          <DataTable
            rows={outstanding}
            columns={duesColumns}
            keyExtractor={(m) => m.id}
            isLoading={loadingDues}
            onRowClick={(m) => navigate(`/members/${m.member.id}`)}
            emptyState={
              <EmptyState
                icon={CheckCircle2}
                title="No pending member dues"
                description="All active memberships are fully settled."
              />
            }
            renderMobileCard={(m) => (
              <Card className="p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold text-ink">{m.member.fullName}</p>
                    <p className="text-xs text-ink-muted">{m.planNameSnapshot}</p>
                  </div>
                  <StatusBadge status={m.paymentStatus} />
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-tone-warning-fg tabular-nums">
                    Due: {formatCurrency(m.outstandingBalance, gym?.currency)}
                  </span>
                  <Button
                    size="sm"
                    onClick={() => {
                      setDefaultMembershipId(m.id);
                      setRecordOpen(true);
                    }}
                  >
                    Collect
                  </Button>
                </div>
              </Card>
            )}
          />
        </TabsContent>
      </Tabs>

      <RecordPaymentDialog
        open={recordOpen}
        onOpenChange={setRecordOpen}
        defaultMembershipId={defaultMembershipId}
      />

      {refundTarget ? (
        <RefundPaymentDialog
          open={Boolean(refundTarget)}
          onOpenChange={(open) => !open && setRefundTarget(null)}
          membershipId={refundTarget.membershipId}
          memberName={refundTarget.memberName}
          maxRefundable={refundTarget.maxRefundable}
        />
      ) : null}

      <PrintableReceiptModal
        paymentId={receiptPaymentId}
        onClose={() => setReceiptPaymentId(null)}
      />
    </div>
  );
}
