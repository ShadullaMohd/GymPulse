import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Clock,
  IndianRupee,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatCurrency,
  formatDateIN,
  formatDateTimeIN,
  formatPhoneDisplay,
  type DateFilterPreset,
} from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useDashboard } from '@/hooks/useDashboard';
import { KpiCard } from '@/components/shared/KpiCard';
import { KpiGridSkeleton, Skeleton } from '@/components/shared/LoadingSkeleton';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const PRESET_OPTIONS: Array<{ value: DateFilterPreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom' },
];

export function DashboardPage() {
  const { gym } = useAuth();
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [preset, setPreset] = useState<DateFilterPreset>('this_month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const chartAccent = isDark ? '#E2C26B' : '#B88A1E';
  const chartSecondary = isDark ? '#D48B54' : '#1C1917';
  const chartGrid = isDark ? '#23232A' : '#EAE4D8';
  const chartTick = isDark ? '#A1A1AA' : '#666159';
  const chartTooltipStyle = {
    borderRadius: '12px',
    border: isDark ? '1px solid #27272E' : '1px solid #E4DFD3',
    backgroundColor: isDark ? '#121215' : '#FFFFFF',
    color: isDark ? '#FAFAFA' : '#161513',
    fontSize: '12px',
    boxShadow: isDark ? '0 10px 30px rgba(0,0,0,0.55)' : '0 8px 20px rgba(22,21,19,0.08)',
  };

  const { data, isLoading, isError, refetch } = useDashboard({
    preset,
    fromDate: customFrom || undefined,
    toDate: customTo || undefined,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={
          data
            ? `${gym?.name} • ${formatDateIN(data.dateRange.fromIso)} – ${formatDateIN(data.dateRange.toIso)}`
            : `${gym?.name} • Live operational overview`
        }
        actions={
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto sm:flex-wrap pb-0.5">
            {PRESET_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={preset === opt.value ? 'default' : 'outline'}
                onClick={() => setPreset(opt.value)}
                className="shrink-0 rounded-full sm:rounded-lg"
              >
                {opt.label}
              </Button>
            ))}
          </div>
        }
      />

      {preset === 'custom' ? (
        <Card className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <span className="text-xs font-medium text-ink-muted uppercase tracking-wider">
              Custom Range:
            </span>
            <div className="grid grid-cols-1 xs:grid-cols-2 sm:flex sm:items-center gap-2">
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-full sm:w-auto"
              />
              <Input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-full sm:w-auto"
              />
            </div>
          </div>
        </Card>
      ) : null}

      {isLoading ? (
        <div className="space-y-6">
          <KpiGridSkeleton count={6} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Skeleton className="h-72 rounded-xl lg:col-span-7" />
            <Skeleton className="h-72 rounded-xl lg:col-span-5" />
          </div>
        </div>
      ) : isError || !data ? (
        <Card className="p-8 text-center space-y-3">
          <AlertCircle className="h-6 w-6 text-tone-danger-fg mx-auto" />
          <p className="text-sm font-medium text-ink">Unable to load dashboard analytics</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </Card>
      ) : (
        <>
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
            <KpiCard
              label="Total Members"
              value={data.kpis.totalMembers}
              sublabel="Registered non-archived members"
              icon={Users}
              onClick={() => navigate('/members')}
            />
            <KpiCard
              label="Active Members"
              value={data.kpis.activeMembers}
              sublabel="Currently valid memberships"
              icon={UserCheck}
              tone="success"
              onClick={() => navigate('/expiries')}
            />
            <KpiCard
              label="Expiring Soon"
              value={data.kpis.expiringSoon}
              sublabel={`Within ${gym?.expiryThresholdDays ?? 7} days`}
              icon={CalendarClock}
              tone="warning"
              onClick={() => navigate('/expiries')}
            />
            <KpiCard
              label="Expired Members"
              value={data.kpis.expiredMembers}
              sublabel="Needs renewal outreach"
              icon={UserX}
              tone="danger"
              onClick={() => navigate('/expiries')}
            />
            <KpiCard
              label="Pending Payments"
              value={formatCurrency(data.kpis.pendingPaymentsAmount, gym?.currency)}
              sublabel={`${data.kpis.pendingPaymentsCount} open balances`}
              icon={Clock}
              tone="warning"
              onClick={() => navigate('/payments')}
            />
            <KpiCard
              label={preset === 'this_month' ? 'Monthly Revenue' : 'Period Revenue'}
              value={formatCurrency(
                preset === 'this_month' ? data.kpis.monthlyRevenue : data.kpis.periodRevenue,
                gym?.currency,
              )}
              sublabel={`Current month: ${formatCurrency(data.kpis.monthlyRevenue, gym?.currency)}`}
              icon={IndianRupee}
              tone="default"
              onClick={() => navigate('/reports')}
            />
          </div>

          {/* Revenue Analytics & Membership Overview */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Revenue Analytics</CardTitle>
                  <CardDescription>
                    Net collections across {formatDateIN(data.dateRange.fromIso)} –{' '}
                    {formatDateIN(data.dateRange.toIso)}
                  </CardDescription>
                </div>
                <span className="text-sm font-semibold text-ink tabular-nums">
                  {formatCurrency(data.kpis.periodRevenue, gym?.currency)}
                </span>
              </CardHeader>
              <CardContent>
                {data.revenueAnalytics.series.length === 0 ? (
                  <p className="py-16 text-center text-sm text-ink-muted">
                    No payments recorded in this date range.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.revenueAnalytics.series}>
                        <defs>
                          <linearGradient id="gpRevenueFill" x1="0" y1="0" x2="0" y2="1">
                            <stop
                              offset="0%"
                              stopColor={chartAccent}
                              stopOpacity={isDark ? 0.34 : 0.22}
                            />
                            <stop offset="100%" stopColor={chartAccent} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: chartTick }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: chartTick }}
                          axisLine={false}
                          tickLine={false}
                          width={55}
                          tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                        />
                        <Tooltip
                          formatter={(value) => [
                            formatCurrency(Number(value), gym?.currency),
                            'Revenue',
                          ]}
                          contentStyle={chartTooltipStyle}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke={chartAccent}
                          strokeWidth={2.5}
                          fill="url(#gpRevenueFill)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {data.revenueAnalytics.byMethod.length > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-line-subtle pt-3">
                    {data.revenueAnalytics.byMethod.map((m) => (
                      <div
                        key={m.method}
                        className="rounded-lg bg-surface-subtle border border-line px-3 py-1.5 text-xs"
                      >
                        <span className="text-ink-muted">{m.method.replaceAll('_', ' ')}: </span>
                        <span className="font-semibold text-ink tabular-nums">
                          {formatCurrency(m.amount, gym?.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Membership Overview</CardTitle>
                <CardDescription>Current status breakdown across gym members</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.membershipOverview.statusBreakdown} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: chartTick }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={96}
                        tick={{ fontSize: 11, fill: chartTick }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip contentStyle={chartTooltipStyle} />
                      <Bar
                        dataKey="count"
                        fill={chartSecondary}
                        radius={[0, 6, 6, 0]}
                        barSize={18}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {data.membershipOverview.planBreakdown.length > 0 ? (
                  <div className="border-t border-line-subtle pt-3 space-y-1.5">
                    <p className="text-xs font-medium text-ink-muted uppercase tracking-wider">
                      Active by Plan
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {data.membershipOverview.planBreakdown.map((p) => (
                        <div
                          key={p.planName}
                          className="flex items-center justify-between rounded-md bg-surface-subtle px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate text-ink-body">{p.planName}</span>
                          <span className="font-semibold text-ink tabular-nums">{p.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>

          {/* Operational Action Feeds */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Upcoming Expirations */}
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Upcoming Expirations</CardTitle>
                  <CardDescription>Members needing timely renewal follow-up</CardDescription>
                </div>
                {gym?.enabledFeatures?.expiries !== false ? (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/expiries')}>
                    View All <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </CardHeader>
              <div className="divide-y divide-line-subtle">
                {data.upcomingExpirations.length === 0 ? (
                  <p className="p-6 text-center text-sm text-ink-muted">
                    No memberships expiring within {gym?.expiryThresholdDays ?? 7} days.
                  </p>
                ) : (
                  data.upcomingExpirations.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => navigate(`/members/${item.memberId}`)}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-surface-hover cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink truncate">
                          {item.member.fullName}
                        </p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {item.planNameSnapshot} • {formatPhoneDisplay(item.member.phone)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-medium text-tone-warning-fg tabular-nums">
                          {item.daysRemaining === 0
                            ? 'Expires today'
                            : `${item.daysRemaining}d left`}
                        </p>
                        <p className="text-[11px] text-ink-muted tabular-nums">
                          {formatDateIN(item.expiryDate)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            {/* Pending Payments */}
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Pending Payments</CardTitle>
                  <CardDescription>Open partial & unpaid membership balances</CardDescription>
                </div>
                {gym?.enabledFeatures?.payments !== false ? (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/payments')}>
                    Collect <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </CardHeader>
              <div className="divide-y divide-line-subtle">
                {data.pendingPayments.length === 0 ? (
                  <p className="p-6 text-center text-sm text-ink-muted">
                    No pending balances right now.
                  </p>
                ) : (
                  data.pendingPayments.map((p) => (
                    <div
                      key={p.membershipId}
                      onClick={() => navigate(`/members/${p.memberId}`)}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-surface-hover cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink truncate">
                          {p.memberName}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {p.planName} • {p.memberCode}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold text-tone-warning-fg tabular-nums">
                          {formatCurrency(p.outstandingBalance, gym?.currency)}
                        </p>
                        <StatusBadge status={p.paymentStatus} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            {/* Recent Member Registrations */}
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Registrations</CardTitle>
                  <CardDescription>Newest members joined at your gym</CardDescription>
                </div>
                {gym?.enabledFeatures?.members !== false ? (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/members?action=new')}>
                    <UserPlus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                ) : null}
              </CardHeader>
              <div className="divide-y divide-line-subtle">
                {data.recentRegistrations.length === 0 ? (
                  <p className="p-6 text-center text-sm text-ink-muted">No members registered yet.</p>
                ) : (
                  data.recentRegistrations.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => navigate(`/members/${m.id}`)}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-surface-hover cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink truncate">{m.fullName}</p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {m.memberCode} • Joined {formatDateIN(m.joiningDate)}
                        </p>
                      </div>
                      <StatusBadge status={m.status} />
                    </div>
                  ))
                )}
              </div>
            </Card>

            {/* Recent Activities */}
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Activities</CardTitle>
                  <CardDescription>Latest operational & ledger events</CardDescription>
                </div>
                {gym?.enabledFeatures?.auditLogs !== false ? (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/audit-logs')}>
                    Logs <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </CardHeader>
              <div className="divide-y divide-line-subtle">
                {data.recentActivities.length === 0 ? (
                  <p className="p-6 text-center text-sm text-ink-muted">No activity yet.</p>
                ) : (
                  data.recentActivities.map((act) => (
                    <div key={act.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-ink">
                          {act.action.replaceAll('_', ' ')}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {act.entityType} • {act.actorName}
                        </p>
                      </div>
                      <span className="text-[11px] text-ink-subtle tabular-nums shrink-0">
                        {formatDateTimeIN(act.createdAt, gym?.timezone)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
