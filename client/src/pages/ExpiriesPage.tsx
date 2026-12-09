import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, MessageSquare, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { formatDateIN, formatPhoneDisplay } from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useMemberships } from '@/hooks/useMemberships';
import { usePlans } from '@/hooks/usePlans';
import { useSendManualWhatsAppReminder } from '@/hooks/useWhatsApp';
import { ApiClientError } from '@/services/apiClient';
import type { MembershipDto } from '@/types/domain';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
import { DataTable, type DataColumn } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { RenewMembershipDialog } from '@/components/memberships/MembershipDialogs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

type ExpiryTab = 'EXPIRING_SOON' | 'EXPIRED' | 'ACTIVE';

function renderDaysIndicator(days: number) {
  if (days < 0) {
    return (
      <span className="inline-flex items-center rounded-md bg-tone-danger-bg border border-tone-danger-border px-2 py-0.5 text-xs font-medium text-tone-danger-fg tabular-nums">
        Expired {Math.abs(days)}d ago
      </span>
    );
  }
  if (days === 0) {
    return (
      <span className="inline-flex items-center rounded-md bg-tone-warning-bg border border-tone-warning-border px-2 py-0.5 text-xs font-medium text-tone-warning-fg">
        Expires today
      </span>
    );
  }
  if (days <= 7) {
    return (
      <span className="inline-flex items-center rounded-md bg-tone-warning-bg border border-tone-warning-border px-2 py-0.5 text-xs font-medium text-tone-warning-fg tabular-nums">
        {days} {days === 1 ? 'day' : 'days'} left
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-tone-success-bg border border-tone-success-border px-2 py-0.5 text-xs font-medium text-tone-success-fg tabular-nums">
      {days} days left
    </span>
  );
}

export function ExpiriesPage() {
  const { gym } = useAuth();
  const whatsappEnabled = gym?.enabledFeatures?.whatsapp !== false;
  const navigate = useNavigate();
  const [tab, setTab] = useState<ExpiryTab>('EXPIRING_SOON');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [planId, setPlanId] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'ALL' | 'UNPAID' | 'PARTIAL' | 'PAID'>('ALL');
  const [sortBy, setSortBy] = useState<'expiryDate' | 'startDate' | 'memberName'>('expiryDate');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const [renewTarget, setRenewTarget] = useState<MembershipDto | null>(null);

  const { data: plans = [] } = usePlans();
  const sendReminder = useSendManualWhatsAppReminder();

  const handleSendWhatsApp = async (ms: MembershipDto) => {
    try {
      await sendReminder.mutateAsync(ms.id);
      toast.success(`WhatsApp reminder sent to ${ms.member?.fullName}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to send WhatsApp reminder');
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = useMemberships({
    tab,
    search: debouncedSearch,
    planId: planId || undefined,
    paymentStatus,
    sortBy,
    sortOrder,
    page,
    pageSize: 15,
  });

  const tabCounts = data?.tabCounts ?? {};

  const handleSort = (field: string) => {
    const typed = field as typeof sortBy;
    if (sortBy === typed) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(typed);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const columns: DataColumn<MembershipDto>[] = [
    {
      key: 'member',
      header: 'Member',
      sortField: 'memberName',
      render: (ms) => (
        <div>
          <p className="font-medium text-ink">{ms.member?.fullName}</p>
          <p className="text-xs text-ink-muted tabular-nums">
            {ms.member?.memberCode} • {formatPhoneDisplay(ms.member?.phone)}
          </p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      render: (ms) => (
        <div>
          <p className="font-medium text-ink">{ms.planNameSnapshot}</p>
          <p className="text-xs text-ink-muted">{ms.durationLabelSnapshot}</p>
        </div>
      ),
    },
    {
      key: 'dates',
      header: 'Validity',
      sortField: 'expiryDate',
      render: (ms) => (
        <div className="text-xs tabular-nums text-ink-body">
          <p>Start: {formatDateIN(ms.startDate)}</p>
          <p className="font-medium text-ink">Expiry: {formatDateIN(ms.expiryDate)}</p>
        </div>
      ),
    },
    {
      key: 'days',
      header: 'Remaining',
      render: (ms) => renderDaysIndicator(ms.daysRemaining),
    },
    {
      key: 'payment',
      header: 'Payment',
      render: (ms) => <StatusBadge status={ms.paymentStatus} />,
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (ms) => (
        <div
          className="flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {whatsappEnabled ? (
            <Button
              size="sm"
              variant="ghost"
              title={
                ms.member?.whatsappOptedOut || !ms.member?.whatsappOptIn
                  ? 'Member opted out of WhatsApp'
                  : 'Send WhatsApp Reminder'
              }
              disabled={
                sendReminder.isPending ||
                ms.member?.whatsappOptedOut ||
                !ms.member?.whatsappOptIn
              }
              onClick={() => void handleSendWhatsApp(ms)}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Remind
            </Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={() => setRenewTarget(ms)}>
            <RefreshCw className="h-3.5 w-3.5" />
            Renew
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Membership Expiries"
        description="Track upcoming renewals, expired memberships, and active plans."
      />

      <Tabs
        value={tab}
        onValueChange={(val) => {
          setTab(val as ExpiryTab);
          setPage(1);
        }}
      >
        <TabsList>
          <TabsTrigger value="EXPIRING_SOON">
            Expiring Soon ({tabCounts.EXPIRING_SOON ?? 0})
          </TabsTrigger>
          <TabsTrigger value="EXPIRED">Expired ({tabCounts.EXPIRED ?? 0})</TabsTrigger>
          <TabsTrigger value="ACTIVE">Active ({tabCounts.ACTIVE ?? 0})</TabsTrigger>
        </TabsList>
      </Tabs>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search member name, phone, or ID..."
            />
          </div>
          <div className="lg:col-span-3">
            <Select
              aria-label="Filter by plan"
              value={planId}
              onChange={(e) => {
                setPlanId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Plans</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="Filter by payment status"
              value={paymentStatus}
              onChange={(e) => {
                setPaymentStatus(e.target.value as typeof paymentStatus);
                setPage(1);
              }}
            >
              <option value="ALL">All Payments</option>
              <option value="PAID">Paid</option>
              <option value="PARTIAL">Partial</option>
              <option value="UNPAID">Unpaid</option>
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="Sort memberships"
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [f, o] = e.target.value.split(':') as [typeof sortBy, typeof sortOrder];
                setSortBy(f);
                setSortOrder(o);
                setPage(1);
              }}
            >
              <option value="expiryDate:asc">Expiry (Earliest)</option>
              <option value="expiryDate:desc">Expiry (Latest)</option>
              <option value="memberName:asc">Member (A–Z)</option>
            </Select>
          </div>
        </div>
      </Card>

      <DataTable
        rows={data?.items ?? []}
        columns={columns}
        keyExtractor={(ms) => ms.id}
        isLoading={isLoading}
        meta={data?.meta}
        onPageChange={setPage}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={handleSort}
        onRowClick={(ms) => ms.member && navigate(`/members/${ms.member.id}`)}
        emptyState={
          <EmptyState
            icon={CalendarClock}
            title={`No ${tab.toLowerCase().replaceAll('_', ' ')} memberships`}
            description="Members matching your current tab and filters will appear here."
          />
        }
        renderMobileCard={(ms) => (
          <Card className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div
                className="min-w-0 cursor-pointer"
                onClick={() => ms.member && navigate(`/members/${ms.member.id}`)}
              >
                <p className="font-semibold text-ink truncate">{ms.member?.fullName}</p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {formatPhoneDisplay(ms.member?.phone)}
                </p>
              </div>
              {renderDaysIndicator(ms.daysRemaining)}
            </div>

            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span className="font-medium text-ink">{ms.planNameSnapshot}</span>
              <span className="tabular-nums">Expires {formatDateIN(ms.expiryDate)}</span>
            </div>

            <div className="flex items-center justify-between border-t border-line-subtle pt-3">
              <StatusBadge status={ms.paymentStatus} />
              <div className="flex items-center gap-2">
                {whatsappEnabled ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={
                      sendReminder.isPending ||
                      ms.member?.whatsappOptedOut ||
                      !ms.member?.whatsappOptIn
                    }
                    onClick={() => void handleSendWhatsApp(ms)}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Remind
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" onClick={() => setRenewTarget(ms)}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Renew
                </Button>
              </div>
            </div>
          </Card>
        )}
      />

      {renewTarget ? (
        <RenewMembershipDialog
          open={Boolean(renewTarget)}
          onOpenChange={(open) => !open && setRenewTarget(null)}
          membership={renewTarget}
          memberName={renewTarget.member?.fullName || 'Member'}
        />
      ) : null}
    </div>
  );
}
