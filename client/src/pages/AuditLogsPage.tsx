import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { formatDateTimeIN } from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useAuditLogs, type AuditLogDto } from '@/hooks/useSettings';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
import { DataTable, type DataColumn } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const ENTITY_TYPES = [
  'Member',
  'Membership',
  'Payment',
  'MembershipPlan',
  'WhatsAppIntegration',
  'WhatsAppMessageLog',
  'Gym',
  'User',
];

export function AuditLogsPage() {
  const { gym } = useAuth();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [entityType, setEntityType] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = useAuditLogs({
    search: debouncedSearch || undefined,
    entityType: entityType || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    page,
    pageSize: 20,
  });

  const columns: DataColumn<AuditLogDto>[] = [
    {
      key: 'action',
      header: 'Action',
      render: (log) => (
        <div>
          <p className="font-medium text-ink">{log.action.replaceAll('_', ' ')}</p>
          <p className="text-xs text-ink-muted">{log.entityType}</p>
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Performed By',
      render: (log) => (
        <div>
          <p className="text-sm text-ink">{log.actorUser?.fullName || 'System Job'}</p>
          {log.actorUser?.email ? (
            <p className="text-xs text-ink-muted">{log.actorUser.email}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'details',
      header: 'Details',
      render: (log) => (
        <span className="text-xs text-ink-muted max-w-xs block truncate">
          {log.metadata ? JSON.stringify(log.metadata) : '—'}
        </span>
      ),
    },
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (log) => (
        <span className="text-xs text-ink-muted tabular-nums whitespace-nowrap">
          {formatDateTimeIN(log.createdAt, gym?.timezone)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit Logs"
        description="Immutable security & operational audit trail scoped to your gym."
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search action, entity, or staff name..."
            />
          </div>
          <div className="lg:col-span-3">
            <Select
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Entities</option>
              {ENTITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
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
      </Card>

      <DataTable
        rows={data?.items ?? []}
        columns={columns}
        keyExtractor={(l) => l.id}
        isLoading={isLoading}
        meta={data?.meta}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            icon={ShieldCheck}
            title="No audit events found"
            description="Sensitive actions across members, payments, plans, and settings are recorded here."
          />
        }
        renderMobileCard={(log) => (
          <Card className="p-4 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-sm text-ink">
                {log.action.replaceAll('_', ' ')}
              </p>
              <span className="text-[11px] text-ink-muted">{log.entityType}</span>
            </div>
            <p className="text-xs text-ink-muted">
              By {log.actorUser?.fullName || 'System'} •{' '}
              {formatDateTimeIN(log.createdAt, gym?.timezone)}
            </p>
          </Card>
        )}
      />
    </div>
  );
}
