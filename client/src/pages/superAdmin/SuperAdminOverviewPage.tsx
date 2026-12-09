import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  Plus,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { formatDateTimeIN, formatPhoneDisplay, GYM_FEATURE_KEYS } from '@fitledger/shared';
import { useSuperAdminOverview } from '@/hooks/useSuperAdmin';
import { PageHeader } from '@/components/shared/PageHeader';
import { KpiCard } from '@/components/shared/KpiCard';
import { KpiGridSkeleton, Skeleton } from '@/components/shared/LoadingSkeleton';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ProvisionGymDialog } from '@/components/superAdmin/ProvisionGymDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function SuperAdminOverviewPage() {
  const navigate = useNavigate();
  const { data, isLoading } = useSuperAdminOverview();
  const [provisionOpen, setProvisionOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Overview"
        description="Provision gyms, authorize emails or phone numbers, and control active features per tenant."
        actions={
          <Button onClick={() => setProvisionOpen(true)}>
            <Plus className="h-4 w-4" />
            Provision Gym & Owner
          </Button>
        }
      />

      {isLoading || !data ? (
        <div className="space-y-5">
          <KpiGridSkeleton count={6} />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
            <KpiCard
              label="Total Gyms"
              value={data.kpis.totalGyms}
              sublabel="Provisioned gym workspaces"
              icon={Building2}
              onClick={() => navigate('/super-admin/gyms')}
            />
            <KpiCard
              label="Active Gyms"
              value={data.kpis.activeGyms}
              sublabel="Currently permitted to log in"
              icon={CheckCircle2}
              tone="success"
              onClick={() => navigate('/super-admin/gyms')}
            />
            <KpiCard
              label="Disabled Gyms"
              value={data.kpis.disabledGyms}
              sublabel="Access suspended"
              icon={ShieldAlert}
              tone={data.kpis.disabledGyms > 0 ? 'danger' : 'default'}
              onClick={() => navigate('/super-admin/gyms')}
            />
            <KpiCard
              label="Authorized Accounts"
              value={data.kpis.totalAuthorizedUsers}
              sublabel={`${data.kpis.activeAuthorizedUsers} active emails / phones`}
              icon={Users}
              onClick={() => navigate('/super-admin/users')}
            />
            <KpiCard
              label="Platform Gym Members"
              value={data.kpis.totalMembersAcrossGyms}
              sublabel="Aggregate active members"
              icon={Users}
            />
            <KpiCard
              label="Recent Background Jobs"
              value={data.recentJobs.length}
              sublabel="Automated system sweeps logged"
              icon={Activity}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Gym Workspaces</CardTitle>
                  <CardDescription>Click a gym to manage feature flags and access</CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/super-admin/gyms')}>
                  Manage All <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </CardHeader>
              <div className="divide-y divide-line-subtle">
                {data.recentGyms.length === 0 ? (
                  <p className="p-6 text-center text-sm text-ink-muted">No gyms provisioned yet.</p>
                ) : (
                  data.recentGyms.map((gym) => {
                    const enabledCount = GYM_FEATURE_KEYS.filter(
                      (k) => gym.enabledFeatures?.[k] !== false,
                    ).length;
                    return (
                      <div
                        key={gym.id}
                        onClick={() => navigate(`/super-admin/gyms/${gym.id}`)}
                        className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-surface-hover cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-ink truncate">{gym.name}</p>
                          <p className="text-xs text-ink-muted truncate">
                            {gym.owner?.email || formatPhoneDisplay(gym.owner?.phone) || 'No owner'}{' '}
                            • {enabledCount}/{GYM_FEATURE_KEYS.length} features active
                          </p>
                        </div>
                        <StatusBadge status={gym.isActive ? 'ACTIVE' : 'INACTIVE'} labelOverride={gym.isActive ? 'Active' : 'Disabled'} />
                      </div>
                    );
                  })
                )}
              </div>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent Super Admin Actions</CardTitle>
                <CardDescription>Platform provisioning, feature changes, and access control</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y divide-line-subtle">
                  {data.recentAdminAudits.length === 0 ? (
                    <p className="p-6 text-center text-sm text-ink-muted">No super admin events yet.</p>
                  ) : (
                    data.recentAdminAudits.map((log) => (
                      <div key={log.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-ink">
                            {log.action.replaceAll('SUPER_ADMIN_', '').replaceAll('_', ' ')}
                          </p>
                          <p className="text-[11px] text-ink-muted truncate">
                            {log.gym?.name || 'Platform'} • {log.actorUser?.fullName || 'Super Admin'}
                          </p>
                        </div>
                        <span className="text-[11px] text-ink-subtle tabular-nums shrink-0">
                          {formatDateTimeIN(log.createdAt)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <ProvisionGymDialog
        open={provisionOpen}
        onOpenChange={setProvisionOpen}
        onCreated={(gymId) => navigate(`/super-admin/gyms/${gymId}`)}
      />
    </div>
  );
}
