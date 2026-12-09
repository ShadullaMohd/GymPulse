import { useState } from 'react';
import { Download, FileBarChart2, FileText } from 'lucide-react';
import { toast } from 'sonner';
import {
  formatCurrency,
  formatDateIN,
  formatDateTimeIN,
  getTodayInTimezone,
} from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useReportSummary } from '@/hooks/useReports';
import { apiDownloadFile } from '@/services/apiClient';
import { PageHeader } from '@/components/shared/PageHeader';
import { KpiCard } from '@/components/shared/KpiCard';
import { KpiGridSkeleton, TableSkeleton } from '@/components/shared/LoadingSkeleton';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function ReportsPage() {
  const { gym } = useAuth();
  const todayIso = getTodayInTimezone(gym?.timezone || 'Asia/Kolkata');

  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [date, setDate] = useState(todayIso);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const { data, isLoading } = useReportSummary({
    period,
    date: fromDate && toDate ? undefined : date,
    fromDate: fromDate && toDate ? fromDate : undefined,
    toDate: fromDate && toDate ? toDate : undefined,
  });

  const buildQueryString = () => {
    const sp = new URLSearchParams({ period });
    if (fromDate && toDate) {
      sp.set('fromDate', fromDate);
      sp.set('toDate', toDate);
    } else if (date) {
      sp.set('date', date);
    }
    return sp.toString();
  };

  const handleExport = async (kind: 'csv' | 'pdf') => {
    setExporting(kind);
    try {
      await apiDownloadFile(
        `/reports/export.${kind}?${buildQueryString()}`,
        `gympulse-report-${period}.${kind}`,
      );
      toast.success(`Report exported as ${kind.toUpperCase()}`);
    } catch {
      toast.error(`Failed to export ${kind.toUpperCase()} report`);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Daily Summaries"
        description="Operational & financial reporting sourced directly from your gym database."
        actions={
          <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center">
            <Button
              variant="outline"
              onClick={() => void handleExport('csv')}
              disabled={exporting !== null}
            >
              <Download className="h-4 w-4" />
              {exporting === 'csv' ? 'Exporting...' : 'Export CSV'}
            </Button>
            <Button
              onClick={() => void handleExport('pdf')}
              disabled={exporting !== null}
            >
              <FileText className="h-4 w-4" />
              {exporting === 'pdf' ? 'Generating PDF...' : 'Export PDF'}
            </Button>
          </div>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={period} onValueChange={(v) => setPeriod(v as typeof period)}>
          <TabsList>
            <TabsTrigger value="daily">Daily Summary</TabsTrigger>
            <TabsTrigger value="weekly">Weekly Summary</TabsTrigger>
            <TabsTrigger value="monthly">Monthly Summary</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="grid grid-cols-1 xs:grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2">
          <Input
            type="date"
            aria-label="Anchor date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setFromDate('');
              setToDate('');
            }}
            className="w-full sm:w-auto"
          />
          <span className="text-xs text-ink-muted xs:col-span-2 sm:col-span-1">or range:</span>
          <Input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full sm:w-auto"
          />
          <Input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full sm:w-auto"
          />
        </div>
      </div>

      {isLoading || !data ? (
        <div className="space-y-4">
          <KpiGridSkeleton count={6} />
          <TableSkeleton rows={4} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
            <KpiCard
              label="Total Active Members"
              value={data.summary.totalActiveMembers}
              sublabel={`Expiring soon: ${data.summary.expiringSoon}`}
              icon={FileBarChart2}
              tone="success"
            />
            <KpiCard
              label="New Registrations"
              value={data.summary.newRegistrations}
              sublabel={`${formatDateIN(data.fromIso)} – ${formatDateIN(data.toIso)}`}
              icon={FileBarChart2}
            />
            <KpiCard
              label="Expired Memberships"
              value={data.summary.expiredMemberships}
              sublabel="Total expired plans"
              icon={FileBarChart2}
              tone="danger"
            />
            <KpiCard
              label="Collected Today"
              value={formatCurrency(data.summary.paymentsCollectedToday, data.currency)}
              sublabel={`Today (${formatDateIN(data.todayIso)})`}
              icon={FileBarChart2}
            />
            <KpiCard
              label="Pending Payments"
              value={formatCurrency(data.summary.pendingPaymentsAmount, data.currency)}
              sublabel={`${data.summary.pendingPaymentsCount} open balances`}
              icon={FileBarChart2}
              tone="warning"
            />
            <KpiCard
              label="Period Net Revenue"
              value={formatCurrency(data.summary.totalRevenue, data.currency)}
              sublabel={`Collections ${formatCurrency(data.summary.totalCollections, data.currency)} − Refunds ${formatCurrency(data.summary.totalRefunds, data.currency)}`}
              icon={FileBarChart2}
            />
          </div>

          {data.methodBreakdown.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Collection Breakdown by Method</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {data.methodBreakdown.map((m) => (
                  <div
                    key={m.method}
                    className="rounded-lg border border-line bg-surface-subtle p-3"
                  >
                    <p className="text-xs font-medium text-ink-muted">
                      {m.method.replaceAll('_', ' ')}
                    </p>
                    <p className="mt-1 text-base font-semibold text-ink tabular-nums">
                      {formatCurrency(m.amount, data.currency)}
                    </p>
                    <p className="text-[11px] text-ink-muted">{m.count} transactions</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Transactions in Selected Period ({data.transactions.length})</CardTitle>
            </CardHeader>
            {data.transactions.length === 0 ? (
              <CardContent>
                <EmptyState
                  icon={FileBarChart2}
                  title="No transactions in this period"
                  description="Try choosing a wider date window or monthly summary."
                />
              </CardContent>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle text-xs uppercase tracking-wider text-ink-muted">
                      <th className="px-4 py-3">Receipt</th>
                      <th className="px-4 py-3">Member</th>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {data.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="px-4 py-3 font-medium tabular-nums">{tx.receiptNumber}</td>
                        <td className="px-4 py-3">
                          {tx.memberName}{' '}
                          <span className="text-xs text-ink-muted">({tx.memberCode})</span>
                        </td>
                        <td className="px-4 py-3">{tx.planName}</td>
                        <td className="px-4 py-3">{tx.method.replaceAll('_', ' ')}</td>
                        <td className="px-4 py-3 text-xs text-ink-muted tabular-nums">
                          {formatDateTimeIN(tx.paymentDate, data.timezone)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-semibold tabular-nums ${
                            tx.type === 'REFUND' ? 'text-tone-danger-fg' : 'text-ink'
                          }`}
                        >
                          {tx.type === 'REFUND' ? '−' : '+'}
                          {formatCurrency(tx.amount, data.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
