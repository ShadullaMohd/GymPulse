import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Download, KeyRound, Moon, Smartphone, Sun, Upload } from 'lucide-react';
import { toast } from 'sonner';
import {
  changePasswordSchema,
  COMMON_TIMEZONES,
  INDIAN_STATES,
  updateGymProfileSchema,
  updateNotificationPreferencesSchema,
  updateUserProfileSchema,
  type ChangePasswordInput,
  type UpdateGymProfileInput,
  type UpdateNotificationPreferencesInput,
  type UpdateUserProfileInput,
} from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import { usePwa } from '@/contexts/PwaContext';
import { useTheme } from '@/contexts/ThemeContext';
import {
  useChangePassword,
  useNotificationPreferences,
  useUpdateGymSettings,
  useUpdateNotificationPreferences,
  useUpdateUserProfile,
  useUploadGymLogo,
} from '@/hooks/useSettings';
import { apiDownloadFile, ApiClientError } from '@/services/apiClient';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function SettingsPage() {
  const { gym, user } = useAuth();
  const { theme, setTheme } = useTheme();
  const { isStandalone, triggerInstall } = usePwa();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);

  const updateGym = useUpdateGymSettings();
  const uploadLogo = useUploadGymLogo();
  const updateProfile = useUpdateUserProfile();
  const changePassword = useChangePassword();
  const { data: notifPrefs } = useNotificationPreferences();
  const updateNotifs = useUpdateNotificationPreferences();

  const gymForm = useForm<UpdateGymProfileInput>({
    resolver: zodResolver(updateGymProfileSchema),
    defaultValues: {
      name: gym?.name ?? '',
      tagline: gym?.tagline ?? '',
      phone: gym?.phone ?? '',
      email: gym?.email ?? '',
      addressLine1: gym?.addressLine1 ?? '',
      addressLine2: gym?.addressLine2 ?? '',
      city: gym?.city ?? '',
      state: gym?.state ?? '',
      postalCode: gym?.postalCode ?? '',
      gstNumber: gym?.gstNumber ?? '',
      timezone: gym?.timezone ?? 'Asia/Kolkata',
      currency: (gym?.currency as UpdateGymProfileInput['currency']) ?? 'INR',
      expiryThresholdDays: gym?.expiryThresholdDays ?? 7,
    },
  });

  useEffect(() => {
    if (!gym) return;
    gymForm.reset({
      name: gym.name,
      tagline: gym.tagline ?? '',
      phone: gym.phone ?? '',
      email: gym.email ?? '',
      addressLine1: gym.addressLine1 ?? '',
      addressLine2: gym.addressLine2 ?? '',
      city: gym.city ?? '',
      state: gym.state ?? '',
      postalCode: gym.postalCode ?? '',
      gstNumber: gym.gstNumber ?? '',
      timezone: gym.timezone,
      currency: gym.currency as UpdateGymProfileInput['currency'],
      expiryThresholdDays: gym.expiryThresholdDays,
    });
  }, [gym, gymForm]);

  const profileForm = useForm<UpdateUserProfileInput>({
    resolver: zodResolver(updateUserProfileSchema),
    defaultValues: {
      fullName: user?.fullName ?? '',
      phone: user?.phone ?? '',
    },
  });

  useEffect(() => {
    if (!user) return;
    profileForm.reset({ fullName: user.fullName, phone: user.phone ?? '' });
  }, [user, profileForm]);

  const passwordForm = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });

  const notifForm = useForm<UpdateNotificationPreferencesInput>({
    resolver: zodResolver(updateNotificationPreferencesSchema),
    defaultValues: {
      expiryAlertsInApp: true,
      paymentAlertsInApp: true,
      dailySummaryEmail: false,
      dailySummaryWhatsApp: true,
      reminderScheduleDays: [2],
    },
  });

  useEffect(() => {
    if (!notifPrefs) return;
    notifForm.reset({
      expiryAlertsInApp: notifPrefs.expiryAlertsInApp,
      paymentAlertsInApp: notifPrefs.paymentAlertsInApp,
      dailySummaryEmail: notifPrefs.dailySummaryEmail,
      dailySummaryWhatsApp: notifPrefs.dailySummaryWhatsApp,
      reminderScheduleDays: notifPrefs.reminderScheduleDays.length
        ? notifPrefs.reminderScheduleDays
        : [2],
    });
  }, [notifPrefs, notifForm]);

  const handleSaveGym = async (values: UpdateGymProfileInput) => {
    try {
      await updateGym.mutateAsync(values);
      toast.success('Gym profile & settings updated');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save gym settings');
    }
  };

  const handleLogoChange = async (file: File | undefined) => {
    if (!file) return;
    try {
      await uploadLogo.mutateAsync(file);
      toast.success('Business logo updated');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to upload logo');
    }
  };

  const handleSaveProfile = async (values: UpdateUserProfileInput) => {
    try {
      await updateProfile.mutateAsync(values);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update profile');
    }
  };

  const handlePasswordChange = async (values: ChangePasswordInput) => {
    try {
      await changePassword.mutateAsync(values);
      passwordForm.reset();
      toast.success('Password changed and other active sessions signed out');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to change password');
    }
  };

  const handleSaveNotifs = async (values: UpdateNotificationPreferencesInput) => {
    try {
      await updateNotifs.mutateAsync(values);
      toast.success('Notification preferences saved');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save preferences');
    }
  };

  const handleFullExport = async () => {
    setExporting(true);
    try {
      await apiDownloadFile('/gyms/current/export', 'gympulse-gym-backup.json');
      toast.success('Gym backup exported');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Manage your gym branding, localization, account security, and data backups."
      />

      <Tabs defaultValue="gym">
        <TabsList>
          <TabsTrigger value="gym">Gym Profile & Localization</TabsTrigger>
          <TabsTrigger value="account">User & Security</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="billing">Subscription & Export</TabsTrigger>
        </TabsList>

        <TabsContent value="gym" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Business Logo</CardTitle>
              <CardDescription>Displayed in your sidebar and branded payment receipts.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-4">
              {gym?.logoUrl ? (
                <img
                  src={gym.logoUrl}
                  alt={gym.name}
                  className="h-16 w-16 rounded-xl object-cover border border-line"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-brand-soft text-brand-soft-fg">
                  <Building2 className="h-7 w-7" />
                </div>
              )}
              <div className="space-y-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={uploadLogo.isPending}
                >
                  <Upload className="h-4 w-4" />
                  {uploadLogo.isPending ? 'Uploading...' : 'Upload Gym Logo'}
                </Button>
                <p className="text-xs text-ink-muted">PNG, JPEG, or WebP up to 2 MB.</p>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handleLogoChange(e.target.files?.[0])}
                />
              </div>
            </CardContent>
          </Card>

          <form onSubmit={gymForm.handleSubmit(handleSaveGym)} noValidate>
            <Card>
              <CardHeader>
                <CardTitle>Gym Details & Operational Settings</CardTitle>
                <CardDescription>
                  Address and GSTIN appear on printed receipts. Timezone governs daily expiry
                  calculations.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="gymName">Business Name *</Label>
                    <Input id="gymName" {...gymForm.register('name')} />
                    {gymForm.formState.errors.name ? (
                      <p className="text-xs text-tone-danger-fg">
                        {gymForm.formState.errors.name.message}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tagline">Tagline</Label>
                    <Input id="tagline" {...gymForm.register('tagline')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gymPhone">Contact Phone</Label>
                    <Input id="gymPhone" {...gymForm.register('phone')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gymEmail">Business Email</Label>
                    <Input id="gymEmail" type="email" {...gymForm.register('email')} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="addr1">Address Line 1</Label>
                    <Input id="addr1" {...gymForm.register('addressLine1')} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="addr2">Address Line 2</Label>
                    <Input id="addr2" {...gymForm.register('addressLine2')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="city">City</Label>
                    <Input id="city" {...gymForm.register('city')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="state">State</Label>
                    <Select id="state" {...gymForm.register('state')}>
                      <option value="">Select state</option>
                      {INDIAN_STATES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="postalCode">PIN Code</Label>
                    <Input id="postalCode" {...gymForm.register('postalCode')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gstNumber">GSTIN (Optional)</Label>
                    <Input id="gstNumber" placeholder="e.g. 29AABCI4512K1Z9" {...gymForm.register('gstNumber')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="timezone">Timezone</Label>
                    <Select id="timezone" {...gymForm.register('timezone')}>
                      {COMMON_TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="currency">Currency</Label>
                    <Select id="currency" {...gymForm.register('currency')}>
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                      <option value="AED">AED</option>
                      <option value="SGD">SGD</option>
                      <option value="GBP">GBP (£)</option>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="threshold">Expiring Soon Threshold (Days)</Label>
                    <Input
                      id="threshold"
                      type="number"
                      min={1}
                      max={60}
                      {...gymForm.register('expiryThresholdDays', { valueAsNumber: true })}
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={updateGym.isPending}>
                    {updateGym.isPending ? 'Saving...' : 'Save Gym Settings'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        <TabsContent value="account" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="h-4 w-4" />
                Mobile App Installation (PWA)
              </CardTitle>
              <CardDescription>
                Install GymPulse on Android, iOS, or desktop for a standalone Play Store-style
                full-screen experience.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <img
                  src="/icons/icon-192.png"
                  alt="GymPulse App"
                  className="h-11 w-11 rounded-xl border border-line"
                />
                <div>
                  <p className="text-sm font-semibold text-ink">GymPulse App</p>
                  <p className="text-xs text-ink-muted">
                    {isStandalone
                      ? 'Installed — running in standalone mobile app mode'
                      : 'Ready to add to your home screen with offline shell support'}
                  </p>
                </div>
              </div>
              {isStandalone ? (
                <StatusBadge status="ACTIVE" labelOverride="Installed" />
              ) : (
                <Button onClick={() => void triggerInstall()}>
                  <Download className="h-4 w-4" />
                  Install Now
                </Button>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Appearance & Color Theme</CardTitle>
              <CardDescription>
                Dark mode is enabled by default. Choose the theme that best fits your desk lighting.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 max-w-xl">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'border-brand bg-brand-soft text-brand-soft-fg'
                    : 'border-line bg-surface hover:bg-surface-hover text-ink'
                }`}
              >
                <Moon className="h-5 w-5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Obsidian Dark (Default)</p>
                  <p className="text-xs text-ink-muted">Royal obsidian &amp; champagne gold theme</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  theme === 'light'
                    ? 'border-brand bg-brand-soft text-brand-soft-fg'
                    : 'border-line bg-surface hover:bg-surface-hover text-ink'
                }`}
              >
                <Sun className="h-5 w-5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Ivory Light Mode</p>
                  <p className="text-xs text-ink-muted">Warm alabaster ivory &amp; espresso charcoal</p>
                </div>
              </button>
            </CardContent>
          </Card>

          <form onSubmit={profileForm.handleSubmit(handleSaveProfile)} noValidate>
            <Card>
              <CardHeader>
                <CardTitle>User Profile</CardTitle>
                <CardDescription>Signed in as {user?.email}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="userName">Full Name</Label>
                  <Input id="userName" {...profileForm.register('fullName')} />
                  {profileForm.formState.errors.fullName ? (
                    <p className="text-xs text-tone-danger-fg">
                      {profileForm.formState.errors.fullName.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="userPhone">Phone</Label>
                  <Input id="userPhone" {...profileForm.register('phone')} />
                </div>
                <Button type="submit" disabled={updateProfile.isPending}>
                  {updateProfile.isPending ? 'Saving...' : 'Update Profile'}
                </Button>
              </CardContent>
            </Card>
          </form>

          <form onSubmit={passwordForm.handleSubmit(handlePasswordChange)} noValidate>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4" />
                  Change Password
                </CardTitle>
                <CardDescription>
                  Updating your password revokes all other active sessions automatically.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="currPass">Current Password</Label>
                  <Input id="currPass" type="password" {...passwordForm.register('currentPassword')} />
                  {passwordForm.formState.errors.currentPassword ? (
                    <p className="text-xs text-tone-danger-fg">
                      {passwordForm.formState.errors.currentPassword.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="newPass">New Password</Label>
                  <Input id="newPass" type="password" {...passwordForm.register('newPassword')} />
                  {passwordForm.formState.errors.newPassword ? (
                    <p className="text-xs text-tone-danger-fg">
                      {passwordForm.formState.errors.newPassword.message}
                    </p>
                  ) : null}
                </div>
                <Button type="submit" disabled={changePassword.isPending}>
                  {changePassword.isPending ? 'Updating...' : 'Change Password'}
                </Button>
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        <TabsContent value="notifications">
          <form onSubmit={notifForm.handleSubmit(handleSaveNotifs)}>
            <Card>
              <CardHeader>
                <CardTitle>Notification Preferences</CardTitle>
                <CardDescription>
                  Control in-app operational alerts and daily summary notifications.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {[
                  {
                    id: 'expiryAlertsInApp' as const,
                    title: 'Expiring Membership Alerts',
                    desc: 'Highlight upcoming membership expirations on your dashboard.',
                    show: true,
                  },
                  {
                    id: 'paymentAlertsInApp' as const,
                    title: 'Pending Payment Reminders',
                    desc: 'Surface unpaid and partial balances requiring collection.',
                    show: gym?.enabledFeatures?.payments !== false,
                  },
                  {
                    id: 'dailySummaryWhatsApp' as const,
                    title: 'Daily Owner Summary on WhatsApp',
                    desc: 'Send end-of-day collection & expiry counts to your WhatsApp number.',
                    show: gym?.enabledFeatures?.whatsapp !== false,
                  },
                  {
                    id: 'dailySummaryEmail' as const,
                    title: 'Daily Summary Email',
                    desc: 'Receive daily summary digest via SMTP when configured.',
                    show: true,
                  },
                ]
                  .filter((i) => i.show)
                  .map((item) => (
                  <label
                    key={item.id}
                    className="flex items-center justify-between rounded-lg border border-line px-4 py-3 cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-medium text-ink">{item.title}</p>
                      <p className="text-xs text-ink-muted">{item.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      className="h-5 w-5 rounded border-line accent-brand"
                      {...notifForm.register(item.id)}
                    />
                  </label>
                ))}
                <div className="pt-2">
                  <Button type="submit" disabled={updateNotifs.isPending}>
                    {updateNotifs.isPending ? 'Saving...' : 'Save Preferences'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        <TabsContent value="billing" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>GymPulse SaaS Subscription</CardTitle>
              <CardDescription>Workspace tier & billing readiness status</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Current Plan</span>
                <span className="font-semibold text-ink">{gym?.subscriptionTier}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Status</span>
                <StatusBadge status={gym?.subscriptionStatus ?? 'ACTIVE'} />
              </div>
              <p className="text-xs text-ink-muted pt-2 border-t border-line-subtle">
                Multi-tenant subscription billing hooks are enabled on your gym account for
                commercial SaaS deployment.
              </p>
            </CardContent>
          </Card>

          {gym?.enabledFeatures?.dataExport !== false ? (
            <Card>
              <CardHeader>
                <CardTitle>Full Gym Data Export</CardTitle>
                <CardDescription>
                  Download a complete portable JSON archive of your plans, members, memberships, and
                  immutable payment ledger.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={() => void handleFullExport()} disabled={exporting}>
                  <Download className="h-4 w-4" />
                  {exporting ? 'Preparing Export...' : 'Download Gym Backup (JSON)'}
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
