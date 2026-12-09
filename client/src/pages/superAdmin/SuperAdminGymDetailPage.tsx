import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  KeyRound,
  Plus,
  Power,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  formatDateTimeIN,
  formatPhoneDisplay,
  GYM_FEATURE_KEYS,
  GYM_FEATURE_LABELS,
  SUBSCRIPTION_STATUSES,
  SUBSCRIPTION_TIERS,
  superAdminAddGymUserSchema,
  superAdminResetUserPasswordSchema,
  USER_ROLES,
  type GymFeatureKey,
  type SuperAdminAddGymUserInput,
  type SuperAdminResetUserPasswordInput,
} from '@fitledger/shared';
import {
  useAddGymUser,
  useResetUserPassword,
  useSuperAdminGymDetail,
  useUpdateGymFeatures,
  useUpdateGymStatus,
  useUpdateUserAccessStatus,
} from '@/hooks/useSuperAdmin';
import { ApiClientError } from '@/services/apiClient';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Skeleton } from '@/components/shared/LoadingSkeleton';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';

export function SuperAdminGymDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data, isLoading, isError } = useSuperAdminGymDetail(id);
  const updateStatus = useUpdateGymStatus();
  const updateFeatures = useUpdateGymFeatures(id ?? '');
  const addUser = useAddGymUser(id ?? '');
  const updateUserStatus = useUpdateUserAccessStatus();
  const resetPassword = useResetUserPassword();

  const [gymConfirmOpen, setGymConfirmOpen] = useState(false);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<{ id: string; name: string } | null>(null);
  const [tier, setTier] = useState('PRO');
  const [subStatus, setSubStatus] = useState('ACTIVE');

  useEffect(() => {
    if (data?.gym) {
      setTier(data.gym.subscriptionTier);
      setSubStatus(data.gym.subscriptionStatus);
    }
  }, [data?.gym]);

  const addUserForm = useForm<SuperAdminAddGymUserInput>({
    resolver: zodResolver(superAdminAddGymUserSchema),
    defaultValues: { fullName: '', email: '', phone: '', password: '', role: 'MANAGER' },
  });

  const resetPwForm = useForm<SuperAdminResetUserPasswordInput>({
    resolver: zodResolver(superAdminResetUserPasswordSchema),
    defaultValues: { newPassword: '' },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-52 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="text-base font-semibold text-ink">Gym workspace not found</p>
        <Button variant="outline" onClick={() => navigate('/super-admin/gyms')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Gyms
        </Button>
      </Card>
    );
  }

  const { gym, counts, authorizedUsers } = data;

  const handleToggleFeature = async (featureKey: GymFeatureKey) => {
    const nextValue = !gym.enabledFeatures[featureKey];
    try {
      await updateFeatures.mutateAsync({
        enabledFeatures: { [featureKey]: nextValue },
      });
      toast.success(
        `${GYM_FEATURE_LABELS[featureKey].label} ${nextValue ? 'enabled' : 'disabled'} for ${gym.name}`,
      );
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update feature');
    }
  };

  const handleSaveSubscription = async () => {
    try {
      await updateFeatures.mutateAsync({
        enabledFeatures: {},
        subscriptionTier: tier as never,
        subscriptionStatus: subStatus as never,
      });
      toast.success('Subscription plan updated');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update subscription');
    }
  };

  const handleAddUserSubmit = async (values: SuperAdminAddGymUserInput) => {
    try {
      await addUser.mutateAsync(values);
      toast.success('Authorized user added to gym');
      addUserForm.reset();
      setAddUserOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to authorize user');
    }
  };

  const handleResetPasswordSubmit = async (values: SuperAdminResetUserPasswordInput) => {
    if (!resetTarget) return;
    try {
      await resetPassword.mutateAsync({ userId: resetTarget.id, input: values });
      toast.success(`Password updated for ${resetTarget.name}`);
      resetPwForm.reset();
      setResetTarget(null);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to reset password');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => navigate('/super-admin/gyms')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink w-fit cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Gyms
        </button>

        <Button
          variant={gym.isActive ? 'destructive' : 'default'}
          size="sm"
          onClick={() => setGymConfirmOpen(true)}
        >
          <Power className="h-4 w-4" />
          {gym.isActive ? 'Disable Gym Workspace' : 'Activate Gym Workspace'}
        </Button>
      </div>

      <PageHeader
        title={gym.name}
        description={`${gym.city ? `${gym.city}, ` : ''}${gym.timezone} • ${counts.members} members • ${counts.memberships} memberships • ${counts.payments} payments`}
        actions={
          <StatusBadge
            status={gym.isActive ? 'ACTIVE' : 'INACTIVE'}
            labelOverride={gym.isActive ? 'Workspace Active' : 'Workspace Disabled'}
          />
        }
      />

      {/* Feature Flags Control Panel */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" />
            Feature Access Controls
          </CardTitle>
          <CardDescription>
            Disabled features are immediately blocked across API endpoints, background jobs, sidebar
            navigation, and direct URL routes for {gym.name}.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {GYM_FEATURE_KEYS.map((key) => {
            const enabled = gym.enabledFeatures[key] !== false;
            return (
              <div
                key={key}
                data-feature={key}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                  enabled
                    ? 'border-brand/50 bg-brand-soft/40'
                    : 'border-line bg-surface-subtle opacity-80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">
                      {GYM_FEATURE_LABELS[key].label}
                    </p>
                    <StatusBadge
                      status={enabled ? 'ACTIVE' : 'INACTIVE'}
                      labelOverride={enabled ? 'Active' : 'Disabled'}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted">
                    {GYM_FEATURE_LABELS[key].description}
                  </p>
                </div>

                <Button
                  size="sm"
                  variant={enabled ? 'outline' : 'default'}
                  disabled={updateFeatures.isPending}
                  onClick={() => void handleToggleFeature(key)}
                >
                  {enabled ? 'Disable Feature' : 'Activate Feature'}
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Subscription Tier & Status */}
      <Card>
        <CardHeader>
          <CardTitle>Subscription Configuration</CardTitle>
          <CardDescription>Manage commercial SaaS billing tier and status</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1.5 sm:w-52">
            <Label>Tier</Label>
            <Select value={tier} onChange={(e) => setTier(e.target.value)}>
              {SUBSCRIPTION_TIERS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5 sm:w-52">
            <Label>Subscription Status</Label>
            <Select value={subStatus} onChange={(e) => setSubStatus(e.target.value)}>
              {SUBSCRIPTION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
          <Button
            onClick={() => void handleSaveSubscription()}
            disabled={updateFeatures.isPending}
          >
            Save Subscription
          </Button>
        </CardContent>
      </Card>

      {/* Authorized Users for this Gym */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Authorized Email & Phone Access ({authorizedUsers.length})</CardTitle>
            <CardDescription>
              Only accounts listed here and marked Active can sign in to {gym.name}.
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => setAddUserOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Authorize User
          </Button>
        </CardHeader>
        <div className="divide-y divide-line-subtle">
          {authorizedUsers.map((entry) => (
            <div
              key={entry.gymUserId}
              className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-5 py-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-ink">{entry.user.fullName}</p>
                  <StatusBadge status="UPCOMING" labelOverride={entry.role} />
                  <StatusBadge
                    status={entry.user.isActive ? 'ACTIVE' : 'INACTIVE'}
                    labelOverride={entry.user.isActive ? 'Active' : 'Disabled'}
                  />
                </div>
                <p className="text-xs text-ink-muted mt-1 tabular-nums">
                  {entry.user.email || 'No email'} •{' '}
                  {entry.user.phone ? formatPhoneDisplay(entry.user.phone) : 'No phone'}
                  {entry.user.lastLoginAt
                    ? ` • Last login ${formatDateTimeIN(entry.user.lastLoginAt)}`
                    : ' • Never logged in'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setResetTarget({ id: entry.user.id, name: entry.user.fullName })}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Reset Password
                </Button>
                <Button
                  size="sm"
                  variant={entry.user.isActive ? 'destructive' : 'default'}
                  disabled={updateUserStatus.isPending}
                  onClick={async () => {
                    try {
                      await updateUserStatus.mutateAsync({
                        userId: entry.user.id,
                        isActive: !entry.user.isActive,
                      });
                      toast.success(
                        entry.user.isActive ? 'User access disabled' : 'User access activated',
                      );
                    } catch (err) {
                      toast.error(err instanceof ApiClientError ? err.message : 'Failed');
                    }
                  }}
                >
                  {entry.user.isActive ? 'Disable' : 'Activate'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <ConfirmDialog
        open={gymConfirmOpen}
        onOpenChange={setGymConfirmOpen}
        title={gym.isActive ? 'Disable Gym Workspace' : 'Activate Gym Workspace'}
        description={
          gym.isActive
            ? `Disabling ${gym.name} immediately revokes active sessions and blocks all its users from signing in.`
            : `Re-activate ${gym.name} so authorized owners and staff can sign in?`
        }
        confirmLabel={gym.isActive ? 'Disable Gym' : 'Activate Gym'}
        variant={gym.isActive ? 'destructive' : 'default'}
        isPending={updateStatus.isPending}
        onConfirm={async () => {
          await updateStatus.mutateAsync({ gymId: gym.id, isActive: !gym.isActive });
          toast.success(gym.isActive ? 'Gym disabled' : 'Gym activated');
          setGymConfirmOpen(false);
        }}
      />

      {/* Authorize New User Dialog */}
      <Dialog open={addUserOpen} onOpenChange={setAddUserOpen}>
        <DialogContent maxWidthClass="max-w-md">
          <DialogHeader>
            <DialogTitle>Authorize Email / Phone Access</DialogTitle>
            <DialogDescription>
              Grant an owner, manager, or staff account login access to {gym.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={addUserForm.handleSubmit(handleAddUserSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Full Name *</Label>
              <Input placeholder="Staff or Manager Name" {...addUserForm.register('fullName')} />
              {addUserForm.formState.errors.fullName ? (
                <p className="text-xs text-tone-danger-fg">
                  {addUserForm.formState.errors.fullName.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label>Authorized Email (Optional if phone provided)</Label>
              <Input type="email" placeholder="staff@gym.in" {...addUserForm.register('email')} />
              {addUserForm.formState.errors.email ? (
                <p className="text-xs text-tone-danger-fg">
                  {addUserForm.formState.errors.email.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label>Authorized Phone Number (Optional if email provided)</Label>
              <Input placeholder="9876543210" {...addUserForm.register('phone')} />
              {addUserForm.formState.errors.phone ? (
                <p className="text-xs text-tone-danger-fg">
                  {addUserForm.formState.errors.phone.message}
                </p>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Role</Label>
                <Select {...addUserForm.register('role')}>
                  {USER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Password *</Label>
                <Input type="password" {...addUserForm.register('password')} />
                {addUserForm.formState.errors.password ? (
                  <p className="text-xs text-tone-danger-fg">
                    {addUserForm.formState.errors.password.message}
                  </p>
                ) : null}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddUserOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={addUser.isPending}>
                <Plus className="h-4 w-4" />
                {addUser.isPending ? 'Authorizing...' : 'Grant Access'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={Boolean(resetTarget)} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent maxWidthClass="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Set a new login password for {resetTarget?.name}. Active sessions will be revoked.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={resetPwForm.handleSubmit(handleResetPasswordSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>New Password *</Label>
              <Input type="password" {...resetPwForm.register('newPassword')} />
              {resetPwForm.formState.errors.newPassword ? (
                <p className="text-xs text-tone-danger-fg">
                  {resetPwForm.formState.errors.newPassword.message}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={resetPassword.isPending}>
                {resetPassword.isPending ? 'Updating...' : 'Update Password'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
