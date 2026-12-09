import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users } from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTimeIN, formatPhoneDisplay } from '@fitledger/shared';
import {
  useSuperAdminUsers,
  useUpdateUserAccessStatus,
  type SuperAdminUserListItem,
} from '@/hooks/useSuperAdmin';
import { ApiClientError } from '@/services/apiClient';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
import { DataTable, type DataColumn } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';

export function SuperAdminUsersPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState<'ALL' | 'ACTIVE' | 'DISABLED'>('ALL');
  const [page, setPage] = useState(1);

  const updateUserStatus = useUpdateUserAccessStatus();

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = useSuperAdminUsers({
    search: debouncedSearch || undefined,
    status,
    page,
    pageSize: 15,
  });

  const toggleAccess = async (u: SuperAdminUserListItem) => {
    try {
      await updateUserStatus.mutateAsync({ userId: u.id, isActive: !u.isActive });
      toast.success(u.isActive ? `Access disabled for ${u.fullName}` : `Access activated for ${u.fullName}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update access');
    }
  };

  const columns: DataColumn<SuperAdminUserListItem>[] = [
    {
      key: 'user',
      header: 'Authorized Account',
      render: (u) => (
        <div>
          <p className="font-medium text-ink">{u.fullName}</p>
          <p className="text-xs text-ink-muted tabular-nums">
            {u.email || 'No email'} • {u.phone ? formatPhoneDisplay(u.phone) : 'No phone'}
          </p>
        </div>
      ),
    },
    {
      key: 'gym',
      header: 'Gym Workspace',
      render: (u) => {
        const primary = u.gymUsers[0];
        return primary ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/super-admin/gyms/${primary.gym.id}`);
            }}
            className="text-left hover:underline cursor-pointer"
          >
            <p className="text-sm font-medium text-ink">{primary.gym.name}</p>
            <p className="text-xs text-ink-muted">{primary.role}</p>
          </button>
        ) : (
          <span className="text-xs text-ink-subtle">—</span>
        );
      },
    },
    {
      key: 'status',
      header: 'Access Status',
      render: (u) => (
        <StatusBadge
          status={u.isActive ? 'ACTIVE' : 'INACTIVE'}
          labelOverride={u.isActive ? 'Authorized' : 'Disabled'}
        />
      ),
    },
    {
      key: 'login',
      header: 'Last Login',
      render: (u) => (
        <span className="text-xs text-ink-muted tabular-nums">
          {u.lastLoginAt ? formatDateTimeIN(u.lastLoginAt) : 'Never'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (u) => (
        <Button
          size="sm"
          variant={u.isActive ? 'outline' : 'default'}
          disabled={updateUserStatus.isPending}
          onClick={(e) => {
            e.stopPropagation();
            void toggleAccess(u);
          }}
        >
          {u.isActive ? 'Disable Access' : 'Activate'}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Authorized Users Directory"
        description="Only phone numbers and emails created here or via gym provisioning can sign in."
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search name, email, phone number, or gym..."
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
              <option value="ALL">All Accounts</option>
              <option value="ACTIVE">Active Accounts</option>
              <option value="DISABLED">Disabled Accounts</option>
            </Select>
          </div>
        </div>
      </Card>

      <DataTable
        rows={data?.items ?? []}
        columns={columns}
        keyExtractor={(u) => u.id}
        isLoading={isLoading}
        meta={data?.meta}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            icon={Users}
            title="No authorized users found"
            description="Provision a gym or authorize a user email/phone from a gym's detail screen."
          />
        }
        renderMobileCard={(u) => (
          <Card className="p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">{u.fullName}</p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {u.email || formatPhoneDisplay(u.phone)}
                </p>
              </div>
              <StatusBadge
                status={u.isActive ? 'ACTIVE' : 'INACTIVE'}
                labelOverride={u.isActive ? 'Authorized' : 'Disabled'}
              />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-line-subtle">
              <span className="text-xs text-ink-muted">{u.gymUsers[0]?.gym.name || '—'}</span>
              <Button size="sm" variant="outline" onClick={() => void toggleAccess(u)}>
                {u.isActive ? 'Disable' : 'Activate'}
              </Button>
            </div>
          </Card>
        )}
      />
    </div>
  );
}
