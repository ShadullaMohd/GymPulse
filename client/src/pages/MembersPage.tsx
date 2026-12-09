import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  Download,
  Phone,
  RotateCcw,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatCurrency, formatDateIN, formatPhoneDisplay } from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useArchiveMember, useMembers } from '@/hooks/useMembers';
import { apiDownloadFile, ApiClientError } from '@/services/apiClient';
import type { MemberListItemDto } from '@/types/domain';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
import { DataTable, type DataColumn } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { MemberFormDialog } from '@/components/members/MemberFormDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { getInitials } from '@/lib/utils';

type MemberStatusFilter =
  | 'ALL'
  | 'ACTIVE'
  | 'EXPIRING_SOON'
  | 'EXPIRED'
  | 'UPCOMING'
  | 'NO_PLAN'
  | 'ARCHIVED';
type PaymentStatusFilter = 'ALL' | 'PAID' | 'PARTIAL' | 'UNPAID';

export function MembersPage() {
  const { gym } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState<MemberStatusFilter>('ALL');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusFilter>('ALL');
  const [sortBy, setSortBy] = useState<'createdAt' | 'fullName' | 'joiningDate' | 'memberCode'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<MemberListItemDto | null>(null);
  const [exporting, setExporting] = useState(false);

  const archiveMutation = useArchiveMember();

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      setAddOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isLoading, isError } = useMembers({
    search: debouncedSearch,
    status,
    paymentStatus,
    sortBy,
    sortOrder,
    page,
    pageSize: 15,
  });

  const handleSort = (field: string) => {
    const typedField = field as typeof sortBy;
    if (sortBy === typedField) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(typedField);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const sp = new URLSearchParams();
      if (debouncedSearch) sp.set('search', debouncedSearch);
      if (status !== 'ALL') sp.set('status', status);
      if (paymentStatus !== 'ALL') sp.set('paymentStatus', paymentStatus);
      await apiDownloadFile(`/members/export.csv?${sp.toString()}`, 'gympulse-members.csv');
      toast.success('Members CSV exported');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!archiveTarget) return;
    try {
      await archiveMutation.mutateAsync({
        id: archiveTarget.id,
        archive: !archiveTarget.isArchived,
      });
      toast.success(
        archiveTarget.isArchived ? 'Member restored to active directory' : 'Member archived',
      );
      setArchiveTarget(null);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Action failed');
    }
  };

  const columns: DataColumn<MemberListItemDto>[] = [
    {
      key: 'member',
      header: 'Member',
      sortField: 'fullName',
      render: (m) => (
        <div className="flex items-center gap-3 min-w-[200px]">
          {m.profilePhotoUrl ? (
            <img
              src={m.profilePhotoUrl}
              alt={m.fullName}
              className="h-9 w-9 rounded-full object-cover border border-line"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-soft-fg">
              {getInitials(m.fullName)}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-medium text-ink truncate">{m.fullName}</p>
            <p className="text-xs text-ink-muted tabular-nums">{m.memberCode}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (m) => (
        <span className="text-sm text-ink-body tabular-nums whitespace-nowrap">
          {formatPhoneDisplay(m.phone)}
        </span>
      ),
    },
    {
      key: 'plan',
      header: 'Current Plan',
      render: (m) =>
        m.currentMembership ? (
          <div>
            <p className="font-medium text-ink">{m.currentMembership.planNameSnapshot}</p>
            <p className="text-xs text-ink-muted tabular-nums">
              Ends {formatDateIN(m.currentMembership.expiryDate)}
            </p>
          </div>
        ) : (
          <span className="text-xs text-ink-subtle">No plan assigned</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (m) =>
        m.isArchived ? (
          <StatusBadge status="ARCHIVED" />
        ) : m.currentMembership ? (
          <StatusBadge status={m.currentMembership.status} />
        ) : (
          <StatusBadge status="NO_PLAN" />
        ),
    },
    {
      key: 'balance',
      header: 'Balance',
      render: (m) => (
        <div className="tabular-nums">
          {m.outstandingBalance > 0 ? (
            <span className="font-medium text-tone-warning-fg">
              {formatCurrency(m.outstandingBalance, gym?.currency)} due
            </span>
          ) : m.currentMembership ? (
            <StatusBadge status={m.currentMembership.paymentStatus} />
          ) : (
            <span className="text-xs text-ink-subtle">—</span>
          )}
        </div>
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      sortField: 'joiningDate',
      render: (m) => (
        <span className="text-sm text-ink-muted tabular-nums whitespace-nowrap">
          {formatDateIN(m.joiningDate)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (m) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/members/${m.id}`)}
          >
            Profile
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title={m.isArchived ? 'Restore member' : 'Archive member'}
            onClick={() => setArchiveTarget(m)}
          >
            {m.isArchived ? (
              <RotateCcw className="h-4 w-4 text-tone-success-fg" />
            ) : (
              <Archive className="h-4 w-4 text-ink-muted" />
            )}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Members"
        description="Search, manage, and review member plans and balances."
        actions={
          <>
            {gym?.enabledFeatures?.dataExport !== false ? (
              <Button variant="outline" onClick={() => void handleExportCsv()} disabled={exporting}>
                <Download className="h-4 w-4" />
                {exporting ? 'Exporting...' : 'Export CSV'}
              </Button>
            ) : null}
            <Button onClick={() => setAddOpen(true)}>
              <UserPlus className="h-4 w-4" />
              Add Member
            </Button>
          </>
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search by name, phone, or Member ID (e.g. MEM-0001)..."
            />
          </div>
          <div className="lg:col-span-3">
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as MemberStatusFilter);
                setPage(1);
              }}
            >
              <option value="ALL">All Active Members</option>
              <option value="ACTIVE">Active Plan</option>
              <option value="EXPIRING_SOON">Expiring Soon</option>
              <option value="EXPIRED">Expired Plan</option>
              <option value="NO_PLAN">No Plan Assigned</option>
              <option value="ARCHIVED">Archived Members</option>
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="Filter by payment status"
              value={paymentStatus}
              onChange={(e) => {
                setPaymentStatus(e.target.value as PaymentStatusFilter);
                setPage(1);
              }}
            >
              <option value="ALL">All Payments</option>
              <option value="PAID">Fully Paid</option>
              <option value="PARTIAL">Partial Due</option>
              <option value="UNPAID">Unpaid</option>
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="Sort members"
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [f, o] = e.target.value.split(':') as [typeof sortBy, typeof sortOrder];
                setSortBy(f);
                setSortOrder(o);
                setPage(1);
              }}
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="fullName:asc">Name (A–Z)</option>
              <option value="joiningDate:desc">Joined (Latest)</option>
              <option value="memberCode:asc">Member ID</option>
            </Select>
          </div>
        </div>
      </Card>

      {isError ? (
        <Card className="p-6 text-center text-sm text-tone-danger-fg">
          Failed to load members. Please refresh and try again.
        </Card>
      ) : (
        <DataTable
          rows={data?.items ?? []}
          columns={columns}
          keyExtractor={(m) => m.id}
          isLoading={isLoading}
          meta={data?.meta}
          onPageChange={setPage}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSort}
          onRowClick={(m) => navigate(`/members/${m.id}`)}
          emptyState={
            <EmptyState
              icon={Users}
              title={search || status !== 'ALL' ? 'No matching members found' : 'No members yet'}
              description={
                search || status !== 'ALL'
                  ? 'Try adjusting your search query or filters.'
                  : 'Add your first gym member to start tracking memberships and payments.'
              }
              action={
                !search && status === 'ALL' ? (
                  <Button onClick={() => setAddOpen(true)}>
                    <UserPlus className="h-4 w-4" />
                    Add First Member
                  </Button>
                ) : undefined
              }
            />
          }
          renderMobileCard={(m) => (
            <Card
              onClick={() => navigate(`/members/${m.id}`)}
              className="p-4 space-y-3 cursor-pointer active:bg-surface-hover"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-soft-fg">
                    {getInitials(m.fullName)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-ink truncate">{m.fullName}</p>
                    <p className="text-xs text-ink-muted tabular-nums">{m.memberCode}</p>
                  </div>
                </div>
                {m.isArchived ? (
                  <StatusBadge status="ARCHIVED" />
                ) : m.currentMembership ? (
                  <StatusBadge status={m.currentMembership.status} />
                ) : (
                  <StatusBadge status="NO_PLAN" />
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Phone className="h-3.5 w-3.5 text-ink-subtle" />
                  {formatPhoneDisplay(m.phone)}
                </span>
                {m.outstandingBalance > 0 ? (
                  <span className="font-semibold text-tone-warning-fg tabular-nums">
                    Due: {formatCurrency(m.outstandingBalance, gym?.currency)}
                  </span>
                ) : null}
              </div>

              {m.currentMembership ? (
                <div className="rounded-lg bg-surface-subtle px-3 py-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">
                    {m.currentMembership.planNameSnapshot}
                  </span>
                  <span className="text-ink-muted tabular-nums">
                    Ends {formatDateIN(m.currentMembership.expiryDate)}
                  </span>
                </div>
              ) : null}
            </Card>
          )}
        />
      )}

      <MemberFormDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={(id) => navigate(`/members/${id}`)}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={archiveTarget?.isArchived ? 'Restore Member' : 'Archive Member'}
        description={
          archiveTarget?.isArchived
            ? `Restore ${archiveTarget.fullName} to your active member directory?`
            : `Archive ${archiveTarget?.fullName}? All membership and payment records will be preserved safely.`
        }
        confirmLabel={archiveTarget?.isArchived ? 'Restore' : 'Archive'}
        variant={archiveTarget?.isArchived ? 'default' : 'destructive'}
        isPending={archiveMutation.isPending}
        onConfirm={() => void handleArchiveConfirm()}
      />
    </div>
  );
}
