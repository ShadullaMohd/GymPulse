import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Plus, Power, Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  formatDateIN,
  formatPhoneDisplay,
  GYM_FEATURE_KEYS,
} from '@fitledger/shared';
import {
  useSuperAdminGyms,
  useUpdateGymStatus,
  type SuperAdminGymListItem,
} from '@/hooks/useSuperAdmin';
import { ApiClientError } from '@/services/apiClient';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
import { DataTable, type DataColumn } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { ProvisionGymDialog } from '@/components/superAdmin/ProvisionGymDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';

export function SuperAdminGymsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState<'ALL' | 'ACTIVE' | 'DISABLED'>('ALL');
  const [page, setPage] = useState(1);

  const [provisionOpen, setProvisionOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<SuperAdminGymListItem | null>(null);

  const updateStatus = useUpdateGymStatus();

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = useSuperAdminGyms({
    search: debouncedSearch || undefined,
    status,
    page,
    pageSize: 15,
  });

  const handleToggleStatus = async () => {
    if (!statusTarget) return;
    try {
      await updateStatus.mutateAsync({
        gymId: statusTarget.id,
        isActive: !statusTarget.isActive,
      });
      toast.success(
        statusTarget.isActive
          ? `${statusTarget.name} disabled (sessions revoked)`
          : `${statusTarget.name} activated`,
      );
      setStatusTarget(null);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update gym status');
    }
  };

  const columns: DataColumn<SuperAdminGymListItem>[] = [
    {
      key: 'gym',
      header: 'Gym Workspace',
      render: (g) => (
        <div>
          <p className="font-medium text-ink">{g.name}</p>
          <p className="text-xs text-ink-muted">
            {g.city ? `${g.city}, ` : ''}
            {g.subscriptionTier} • {g.membersCount} members
          </p>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Authorized Owner',
      render: (g) =>
        g.owner ? (
          <div>
            <p className="text-sm text-ink">{g.owner.fullName}</p>
            <p className="text-xs text-ink-muted tabular-nums">
              {g.owner.email || formatPhoneDisplay(g.owner.phone)}
              {g.owner.email && g.owner.phone ? ` • ${formatPhoneDisplay(g.owner.phone)}` : ''}
            </p>
          </div>
        ) : (
          <span className="text-xs text-ink-subtle">—</span>
        ),
    },
    {
      key: 'features',
      header: 'Features',
      render: (g) => {
        const count = GYM_FEATURE_KEYS.filter((k) => g.enabledFeatures?.[k] !== false).length;
        const waOn = g.enabledFeatures?.whatsapp !== false;
        return (
          <div className="space-y-1">
            <p className="text-xs font-medium text-ink tabular-nums">
              {count} / {GYM_FEATURE_KEYS.length} enabled
            </p>
            <p className="text-[11px] text-ink-muted">
              WhatsApp: {waOn ? 'Active' : 'Disabled'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (g) => (
        <StatusBadge
          status={g.isActive ? 'ACTIVE' : 'INACTIVE'}
          labelOverride={g.isActive ? 'Active' : 'Disabled'}
        />
      ),
    },
    {
      key: 'created',
      header: 'Created',
      render: (g) => (
        <span className="text-xs text-ink-muted tabular-nums">{formatDateIN(g.createdAt)}</span>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (g) => (
        <div
          className="flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(`/super-admin/gyms/${g.id}`)}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Configure
          </Button>
          <Button
            size="icon"
            variant="ghost"
            title={g.isActive ? 'Disable Gym' : 'Activate Gym'}
            onClick={() => setStatusTarget(g)}
          >
            <Power
              className={`h-4 w-4 ${
                g.isActive ? 'text-tone-danger-fg' : 'text-tone-success-fg'
              }`}
            />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Gyms & Feature Controls"
        description="Onboard new gyms with owner credentials and manage active modules per tenant."
        actions={
          <Button onClick={() => setProvisionOpen(true)}>
            <Plus className="h-4 w-4" />
            Provision New Gym
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search gym name, city, owner email, or mobile number..."
            />
          </div>
          <div className="sm:col-span-4">
            <Select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as typeof status);
                setPage(1);
              }}
            >
              <option value="ALL">All Gyms</option>
              <option value="ACTIVE">Active Gyms</option>
              <option value="DISABLED">Disabled Gyms</option>
            </Select>
          </div>
        </div>
      </Card>

      <DataTable
        rows={data?.items ?? []}
        columns={columns}
        keyExtractor={(g) => g.id}
        isLoading={isLoading}
        meta={data?.meta}
        onPageChange={setPage}
        onRowClick={(g) => navigate(`/super-admin/gyms/${g.id}`)}
        emptyState={
          <EmptyState
            icon={Building2}
            title="No gyms found"
            description="Provision a gym and owner account so they can sign in to GymPulse."
            action={
              <Button onClick={() => setProvisionOpen(true)}>
                <Plus className="h-4 w-4" />
                Provision First Gym
              </Button>
            }
          />
        }
        renderMobileCard={(g) => (
          <Card
            onClick={() => navigate(`/super-admin/gyms/${g.id}`)}
            className="p-4 space-y-3 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">{g.name}</p>
                <p className="text-xs text-ink-muted">
                  {g.owner?.email || formatPhoneDisplay(g.owner?.phone)}
                </p>
              </div>
              <StatusBadge
                status={g.isActive ? 'ACTIVE' : 'INACTIVE'}
                labelOverride={g.isActive ? 'Active' : 'Disabled'}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-ink-muted border-t border-line-subtle pt-2.5">
              <span>
                {GYM_FEATURE_KEYS.filter((k) => g.enabledFeatures?.[k] !== false).length}/
                {GYM_FEATURE_KEYS.length} features
              </span>
              <span className="font-medium text-brand dark:text-brand-soft-fg">Configure →</span>
            </div>
          </Card>
        )}
      />

      <ProvisionGymDialog
        open={provisionOpen}
        onOpenChange={setProvisionOpen}
        onCreated={(id) => navigate(`/super-admin/gyms/${id}`)}
      />

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => !open && setStatusTarget(null)}
        title={statusTarget?.isActive ? 'Disable Gym Workspace' : 'Activate Gym Workspace'}
        description={
          statusTarget?.isActive
            ? `Disabling "${statusTarget.name}" immediately signs out all users in this gym and blocks login until re-enabled.`
            : `Re-activate "${statusTarget?.name}" so authorized users can sign in again?`
        }
        confirmLabel={statusTarget?.isActive ? 'Disable Gym' : 'Activate Gym'}
        variant={statusTarget?.isActive ? 'destructive' : 'default'}
        isPending={updateStatus.isPending}
        onConfirm={() => void handleToggleStatus()}
      />
    </div>
  );
}
