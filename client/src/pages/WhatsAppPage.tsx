import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Activity,
  CheckCircle2,
  MessageSquare,
  Play,
  Shield,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  formatDateTimeIN,
  formatPhoneDisplay,
  updateWhatsAppConfigSchema,
  WHATSAPP_DELIVERY_STATUSES,
  type UpdateWhatsAppConfigInput,
} from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import {
  useJobExecutionLogs,
  useRunAutomationNow,
  useUpdateWhatsAppConfig,
  useWhatsAppConfig,
  useWhatsAppLogs,
  type WhatsAppLogDto,
} from '@/hooks/useWhatsApp';
import { ApiClientError } from '@/services/apiClient';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable, type DataColumn } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { SearchInput } from '@/components/shared/SearchInput';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Skeleton } from '@/components/shared/LoadingSkeleton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const REMINDER_DAY_CHOICES = [7, 3, 2, 1, 0];

export function WhatsAppPage() {
  const { gym } = useAuth();
  const [tab, setTab] = useState<'settings' | 'logs' | 'jobs'>('settings');

  const { data: config, isLoading: loadingConfig } = useWhatsAppConfig();
  const updateConfig = useUpdateWhatsAppConfig();
  const runAutomation = useRunAutomationNow();

  const [logSearch, setLogSearch] = useState('');
  const [logStatus, setLogStatus] = useState('');
  const [logPage, setLogPage] = useState(1);

  const { data: logsData, isLoading: loadingLogs } = useWhatsAppLogs({
    search: logSearch || undefined,
    status: (logStatus || undefined) as never,
    page: logPage,
    pageSize: 15,
  });

  const { data: jobs = [], isLoading: loadingJobs } = useJobExecutionLogs();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UpdateWhatsAppConfigInput>({
    resolver: zodResolver(updateWhatsAppConfigSchema),
    defaultValues: {
      provider: 'META_CLOUD_API',
      isEnabled: false,
      phoneNumberId: '',
      businessAccountId: '',
      accessToken: '',
      apiVersion: 'v21.0',
      reminderTemplateName: 'membership_expiry_reminder',
      reminderTemplateLanguage: 'en',
      dailyReportTemplateName: 'daily_gym_report',
      reminderDaysBefore: [2],
      reminderSendHour: 9,
      ownerReportEnabled: false,
      ownerWhatsAppNumber: '',
      ownerReportHour: 21,
    },
  });

  useEffect(() => {
    if (!config) return;
    reset({
      provider: config.provider,
      isEnabled: config.isEnabled,
      phoneNumberId: config.phoneNumberId ?? '',
      businessAccountId: config.businessAccountId ?? '',
      accessToken: '',
      apiVersion: config.apiVersion,
      reminderTemplateName: config.reminderTemplateName,
      reminderTemplateLanguage: config.reminderTemplateLanguage,
      dailyReportTemplateName: config.dailyReportTemplateName,
      reminderDaysBefore: config.reminderDaysBefore.length ? config.reminderDaysBefore : [2],
      reminderSendHour: config.reminderSendHour,
      ownerReportEnabled: config.ownerReportEnabled,
      ownerWhatsAppNumber: config.ownerWhatsAppNumber ?? '',
      ownerReportHour: config.ownerReportHour,
    });
  }, [config, reset]);

  const reminderDays = watch('reminderDaysBefore') ?? [2];
  const isEnabled = watch('isEnabled');
  const ownerReportEnabled = watch('ownerReportEnabled');

  const toggleReminderDay = (day: number) => {
    const exists = reminderDays.includes(day);
    if (exists && reminderDays.length === 1) return;
    const next = exists ? reminderDays.filter((d) => d !== day) : [...reminderDays, day];
    setValue('reminderDaysBefore', next, { shouldValidate: true });
  };

  const onSubmit = async (values: UpdateWhatsAppConfigInput) => {
    try {
      await updateConfig.mutateAsync(values);
      setValue('accessToken', '');
      toast.success('WhatsApp configuration saved securely');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save configuration');
    }
  };

  const handleRunNow = async () => {
    try {
      await runAutomation.mutateAsync();
      toast.success('Automation cycle executed');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to execute job');
    }
  };

  const logColumns: DataColumn<WhatsAppLogDto>[] = [
    {
      key: 'recipient',
      header: 'Recipient',
      render: (l) => (
        <div>
          <p className="font-medium text-ink">
            {l.member ? l.member.fullName : 'Gym Owner Report'}
          </p>
          <p className="text-xs text-ink-muted tabular-nums">
            {formatPhoneDisplay(l.recipientPhone)}
            {l.member ? ` • ${l.member.memberCode}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Message Type',
      render: (l) => (
        <div>
          <p className="text-sm text-ink">{l.messageType.replaceAll('_', ' ')}</p>
          <p className="text-xs text-ink-muted">{l.templateName}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Delivery Status',
      render: (l) => (
        <div className="space-y-1">
          <StatusBadge status={l.status} />
          {l.errorMessage ? (
            <p className="text-[11px] text-tone-danger-fg max-w-xs truncate" title={l.errorMessage}>
              {l.errorMessage}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'attempts',
      header: 'Attempts',
      render: (l) => (
        <span className="text-xs text-ink-muted tabular-nums">
          {l.attemptCount} / {l.maxAttempts}
        </span>
      ),
    },
    {
      key: 'time',
      header: 'Timestamp',
      render: (l) => (
        <span className="text-xs text-ink-muted tabular-nums">
          {formatDateTimeIN(l.sentAt ?? l.createdAt, gym?.timezone)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="WhatsApp Automation"
        description="Official WhatsApp Business Cloud API integration for expiry reminders and daily owner summaries."
        actions={
          <Button
            variant="outline"
            onClick={() => void handleRunNow()}
            disabled={runAutomation.isPending}
          >
            <Play className="h-4 w-4" />
            {runAutomation.isPending ? 'Running Check...' : 'Run Expiry & Reminder Check'}
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="settings">API & Reminder Settings</TabsTrigger>
          <TabsTrigger value="logs">Message Logs</TabsTrigger>
          <TabsTrigger value="jobs">Background Jobs</TabsTrigger>
        </TabsList>

        <TabsContent value="settings">
          {loadingConfig ? (
            <Skeleton className="h-96 w-full rounded-xl" />
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="space-y-5 lg:col-span-8"
                noValidate
              >
                <Card>
                  <CardHeader>
                    <CardTitle>Meta WhatsApp Cloud API Credentials</CardTitle>
                    <CardDescription>
                      Access tokens are encrypted at rest with AES-256-GCM and never exposed in API
                      responses.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between rounded-lg border border-line bg-surface-subtle px-4 py-3">
                      <div>
                        <p className="text-sm font-medium text-ink">
                          Enable WhatsApp Automation
                        </p>
                        <p className="text-xs text-ink-muted">
                          Send automated reminders and manual notifications via Cloud API.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        className="h-5 w-5 rounded border-line accent-brand"
                        {...register('isEnabled')}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="phoneNumberId">Phone Number ID</Label>
                        <Input
                          id="phoneNumberId"
                          placeholder="e.g. 104293847192837"
                          {...register('phoneNumberId')}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="businessAccountId">WhatsApp Business Account ID</Label>
                        <Input
                          id="businessAccountId"
                          placeholder="Optional WABA ID"
                          {...register('businessAccountId')}
                        />
                      </div>

                      <div className="space-y-1.5 sm:col-span-2">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="accessToken">Permanent System Access Token</Label>
                          {config?.hasAccessToken ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-tone-success-fg">
                              <Shield className="h-3.5 w-3.5" />
                              Configured (••••{config.accessTokenLast4})
                            </span>
                          ) : (
                            <span className="text-xs text-ink-muted">Not configured</span>
                          )}
                        </div>
                        <Input
                          id="accessToken"
                          type="password"
                          autoComplete="off"
                          placeholder={
                            config?.hasAccessToken
                              ? 'Leave blank to keep existing encrypted token'
                              : 'Paste Meta Cloud API permanent token'
                          }
                          {...register('accessToken')}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="apiVersion">Graph API Version</Label>
                        <Input id="apiVersion" placeholder="v21.0" {...register('apiVersion')} />
                        {errors.apiVersion ? (
                          <p className="text-xs text-tone-danger-fg">{errors.apiVersion.message}</p>
                        ) : null}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="lang">Template Language Code</Label>
                        <Input id="lang" placeholder="en" {...register('reminderTemplateLanguage')} />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Reminder Schedule & Templates</CardTitle>
                    <CardDescription>
                      Only approved Meta templates are sent outside the 24-hour customer service
                      window, respecting member opt-out preferences.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="tplName">Expiry Reminder Template Name</Label>
                        <Input id="tplName" {...register('reminderTemplateName')} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="sendHour">
                          Daily Send Hour ({gym?.timezone || 'Asia/Kolkata'})
                        </Label>
                        <Select
                          id="sendHour"
                          {...register('reminderSendHour', { valueAsNumber: true })}
                        >
                          {Array.from({ length: 24 }).map((_, hr) => (
                            <option key={hr} value={hr}>
                              {String(hr).padStart(2, '0')}:00
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Send Reminder Days Before Expiry</Label>
                      <div className="flex flex-wrap gap-2">
                        {REMINDER_DAY_CHOICES.map((d) => {
                          const active = reminderDays.includes(d);
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => toggleReminderDay(d)}
                              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'border-brand bg-brand text-brand-fg'
                                  : 'border-line bg-surface text-ink-body hover:bg-surface-hover'
                              }`}
                            >
                              {d === 0 ? 'On Expiry Day' : `${d} ${d === 1 ? 'day' : 'days'} before`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="border-t border-line-subtle pt-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-ink">
                            Daily Gym Owner Summary via WhatsApp
                          </p>
                          <p className="text-xs text-ink-muted">
                            Receive end-of-day active members, collections, and pending dues.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          className="h-5 w-5 rounded border-line accent-brand"
                          {...register('ownerReportEnabled')}
                        />
                      </div>

                      {ownerReportEnabled ? (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                          <div className="space-y-1.5">
                            <Label htmlFor="ownerPhone">Owner WhatsApp Number</Label>
                            <Input
                              id="ownerPhone"
                              placeholder="9876543210"
                              {...register('ownerWhatsAppNumber')}
                            />
                            {errors.ownerWhatsAppNumber ? (
                              <p className="text-xs text-tone-danger-fg">
                                {errors.ownerWhatsAppNumber.message}
                              </p>
                            ) : null}
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="dailyTpl">Daily Report Template</Label>
                            <Input id="dailyTpl" {...register('dailyReportTemplateName')} />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="ownerHour">Report Hour</Label>
                            <Select
                              id="ownerHour"
                              {...register('ownerReportHour', { valueAsNumber: true })}
                            >
                              {Array.from({ length: 24 }).map((_, hr) => (
                                <option key={hr} value={hr}>
                                  {String(hr).padStart(2, '0')}:00
                                </option>
                              ))}
                            </Select>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>

                <div className="flex justify-end">
                  <Button type="submit" disabled={isSubmitting || updateConfig.isPending}>
                    {updateConfig.isPending ? 'Saving...' : 'Save WhatsApp Settings'}
                  </Button>
                </div>
              </form>

              <div className="space-y-4 lg:col-span-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Approved Template Preview</CardTitle>
                    <CardDescription>
                      Register this template in Meta WhatsApp Manager with parameters{' '}
                      <code>{'{{1}}'}</code>, <code>{'{{2}}'}</code>, <code>{'{{3}}'}</code>.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="rounded-lg border border-line bg-surface-subtle p-4 text-xs leading-relaxed text-ink whitespace-pre-line">
                      {`Hello {{1}},

Your gym membership at {{2}} is expiring on {{3}}.

We would love to have you continue your fitness journey with us.

Please contact us or visit the gym to renew your membership.

Thank you!`}
                    </div>
                    <div className="text-xs text-ink-muted space-y-1">
                      <p>
                        <strong>Status:</strong>{' '}
                        {isEnabled ? (
                          <span className="text-tone-success-fg font-medium">Enabled</span>
                        ) : (
                          <span>Disabled (configure credentials above)</span>
                        )}
                      </p>
                      <p>
                        <strong>Duplicate Protection:</strong> Enforced per membership, reminder
                        offset, and expiry date.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="logs" className="space-y-4">
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <SearchInput
                  value={logSearch}
                  onChange={(v) => {
                    setLogSearch(v);
                    setLogPage(1);
                  }}
                  placeholder="Search by member name, code, or phone..."
                />
              </div>
              <div className="sm:col-span-4">
                <Select
                  value={logStatus}
                  onChange={(e) => {
                    setLogStatus(e.target.value);
                    setLogPage(1);
                  }}
                >
                  <option value="">All Delivery Statuses</option>
                  {WHATSAPP_DELIVERY_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </Card>

          <DataTable
            rows={logsData?.items ?? []}
            columns={logColumns}
            keyExtractor={(l) => l.id}
            isLoading={loadingLogs}
            meta={logsData?.meta}
            onPageChange={setLogPage}
            emptyState={
              <EmptyState
                icon={MessageSquare}
                title="No WhatsApp messages logged yet"
                description="Sent, failed, and skipped reminder delivery attempts appear here."
              />
            }
            renderMobileCard={(l) => (
              <Card className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink">
                      {l.member?.fullName || 'Daily Owner Report'}
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      {formatPhoneDisplay(l.recipientPhone)}
                    </p>
                  </div>
                  <StatusBadge status={l.status} />
                </div>
                {l.errorMessage ? (
                  <p className="text-xs text-tone-danger-fg">{l.errorMessage}</p>
                ) : null}
                <p className="text-xs text-ink-muted tabular-nums">
                  {formatDateTimeIN(l.sentAt ?? l.createdAt, gym?.timezone)}
                </p>
              </Card>
            )}
          />
        </TabsContent>

        <TabsContent value="jobs">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Recent Scheduler Runs</CardTitle>
              <CardDescription>
                Server-side background jobs for expiry checks, automated reminders, and retries.
              </CardDescription>
            </CardHeader>
            {loadingJobs ? (
              <CardContent>
                <Skeleton className="h-44 w-full" />
              </CardContent>
            ) : jobs.length === 0 ? (
              <CardContent>
                <EmptyState
                  icon={Activity}
                  title="No background job runs recorded yet"
                  description="Scheduled checks run automatically in the background or via Run Expiry Check above."
                />
              </CardContent>
            ) : (
              <div className="divide-y divide-line-subtle">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between px-5 py-3.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-brand dark:text-brand-soft-fg shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-ink">
                          {job.jobName.replaceAll('_', ' ')}
                        </p>
                        <p className="text-xs text-ink-muted">
                          Processed: {job.processedCount}{' '}
                          {job.errorMessage ? `• Error: ${job.errorMessage}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge
                        status={
                          job.status === 'SUCCESS'
                            ? 'COMPLETED'
                            : job.status === 'FAILED'
                              ? 'FAILED'
                              : 'PENDING'
                        }
                      />
                      <span className="text-xs text-ink-subtle tabular-nums">
                        {formatDateTimeIN(job.startedAt, gym?.timezone)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
