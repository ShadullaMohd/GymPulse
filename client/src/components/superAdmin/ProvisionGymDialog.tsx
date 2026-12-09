import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  COMMON_TIMEZONES,
  DEFAULT_GYM_FEATURES,
  GYM_FEATURE_KEYS,
  GYM_FEATURE_LABELS,
  INDIAN_STATES,
  SUBSCRIPTION_STATUSES,
  SUBSCRIPTION_TIERS,
  superAdminCreateGymSchema,
  type GymFeatureKey,
  type SuperAdminCreateGymInput,
} from '@fitledger/shared';
import { useProvisionGym } from '@/hooks/useSuperAdmin';
import { ApiClientError } from '@/services/apiClient';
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

interface ProvisionGymDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (gymId: string) => void;
}

export function ProvisionGymDialog({
  open,
  onOpenChange,
  onCreated,
}: ProvisionGymDialogProps) {
  const provisionMutation = useProvisionGym();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SuperAdminCreateGymInput>({
    resolver: zodResolver(superAdminCreateGymSchema),
    defaultValues: {
      ownerFullName: '',
      ownerEmail: '',
      ownerPhone: '',
      initialPassword: '',
      gymName: '',
      tagline: '',
      gymPhone: '',
      gymEmail: '',
      addressLine1: '',
      city: '',
      state: '',
      postalCode: '',
      gstNumber: '',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      expiryThresholdDays: 7,
      subscriptionTier: 'PRO',
      subscriptionStatus: 'ACTIVE',
      enabledFeatures: { ...DEFAULT_GYM_FEATURES },
    },
  });

  useEffect(() => {
    if (open) {
      setServerError(null);
      reset({
        ownerFullName: '',
        ownerEmail: '',
        ownerPhone: '',
        initialPassword: '',
        gymName: '',
        tagline: '',
        gymPhone: '',
        gymEmail: '',
        addressLine1: '',
        city: '',
        state: '',
        postalCode: '',
        gstNumber: '',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        expiryThresholdDays: 7,
        subscriptionTier: 'PRO',
        subscriptionStatus: 'ACTIVE',
        enabledFeatures: { ...DEFAULT_GYM_FEATURES },
      });
    }
  }, [open, reset]);

  const features = watch('enabledFeatures');

  const toggleFeature = (key: GymFeatureKey) => {
    setValue(`enabledFeatures.${key}`, !features[key], { shouldDirty: true });
  };

  const onSubmit = async (values: SuperAdminCreateGymInput) => {
    setServerError(null);
    try {
      const res = await provisionMutation.mutateAsync(values);
      toast.success(`Gym "${res.data.gym.name}" provisioned & owner access granted`);
      onOpenChange(false);
      onCreated?.(res.data.gym.id);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to provision gym';
      setServerError(msg);
      toast.error(msg);
    }
  };

  const pending = isSubmitting || provisionMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidthClass="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Provision Gym & Grant Owner Access</DialogTitle>
          <DialogDescription>
            Collect gym onboarding details, authorize the owner email and/or mobile number, and
            configure active product features.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          {serverError ? (
            <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
              {serverError}
            </div>
          ) : null}

          <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              1. Authorized Owner Credentials (Email and/or Phone required)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="saOwnerName">Owner Full Name *</Label>
                <Input id="saOwnerName" placeholder="e.g. Vikram Malhotra" {...register('ownerFullName')} />
                {errors.ownerFullName ? (
                  <p className="text-xs text-tone-danger-fg">{errors.ownerFullName.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saPassword">Initial Login Password *</Label>
                <Input
                  id="saPassword"
                  type="password"
                  placeholder="Min 8 chars with letter & number"
                  {...register('initialPassword')}
                />
                {errors.initialPassword ? (
                  <p className="text-xs text-tone-danger-fg">{errors.initialPassword.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saOwnerEmail">Authorized Email</Label>
                <Input
                  id="saOwnerEmail"
                  type="email"
                  placeholder="owner@gymdomain.in"
                  {...register('ownerEmail')}
                />
                {errors.ownerEmail ? (
                  <p className="text-xs text-tone-danger-fg">{errors.ownerEmail.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saOwnerPhone">Authorized Mobile Number</Label>
                <Input
                  id="saOwnerPhone"
                  placeholder="9876543210"
                  {...register('ownerPhone')}
                />
                {errors.ownerPhone ? (
                  <p className="text-xs text-tone-danger-fg">{errors.ownerPhone.message}</p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              2. Gym Profile & Subscription
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="saGymName">Gym / Studio Name *</Label>
                <Input id="saGymName" placeholder="e.g. Titan Barbell Club" {...register('gymName')} />
                {errors.gymName ? (
                  <p className="text-xs text-tone-danger-fg">{errors.gymName.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saGymPhone">Gym Desk Phone</Label>
                <Input id="saGymPhone" placeholder="Optional" {...register('gymPhone')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saGymEmail">Gym Business Email</Label>
                <Input id="saGymEmail" type="email" placeholder="Optional" {...register('gymEmail')} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="saAddr">Address</Label>
                <Input id="saAddr" placeholder="Street / Area" {...register('addressLine1')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saCity">City</Label>
                <Input id="saCity" placeholder="Mumbai" {...register('city')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saState">State</Label>
                <Select id="saState" {...register('state')}>
                  <option value="">Select state</option>
                  {INDIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saGst">GSTIN (Optional)</Label>
                <Input id="saGst" placeholder="e.g. 27AABCT1234E1Z5" {...register('gstNumber')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saTz">Timezone</Label>
                <Select id="saTz" {...register('timezone')}>
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saTier">Subscription Tier</Label>
                <Select id="saTier" {...register('subscriptionTier')}>
                  {SUBSCRIPTION_TIERS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saStatus">Subscription Status</Label>
                <Select id="saStatus" {...register('subscriptionStatus')}>
                  {SUBSCRIPTION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              3. Enabled Features for This Gym
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {GYM_FEATURE_KEYS.map((key) => {
                const enabled = features[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleFeature(key)}
                    className={`flex items-start justify-between gap-3 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                      enabled
                        ? 'border-brand bg-brand-soft/60 text-ink'
                        : 'border-line bg-surface text-ink-muted opacity-75'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold text-ink">
                        {GYM_FEATURE_LABELS[key].label}
                      </p>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        {GYM_FEATURE_LABELS[key].description}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${
                        enabled
                          ? 'bg-tone-success-bg text-tone-success-fg'
                          : 'bg-tone-neutral-bg text-tone-neutral-fg'
                      }`}
                    >
                      {enabled ? 'Active' : 'Disabled'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Provisioning...' : 'Create Gym & Grant Access'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
