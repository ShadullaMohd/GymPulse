import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  CalendarPlus,
  Camera,
  Edit3,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  formatCurrency,
  formatDateIN,
  formatDateTimeIN,
  formatPhoneDisplay,
} from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import {
  useArchiveMember,
  useMemberProfile,
  useUploadMemberPhoto,
} from '@/hooks/useMembers';
import { ApiClientError } from '@/services/apiClient';
import { MemberFormDialog } from '@/components/members/MemberFormDialog';
import {
  AssignMembershipDialog,
  CancelMembershipDialog,
  ExtendMembershipDialog,
  RenewMembershipDialog,
  UpgradeMembershipDialog,
} from '@/components/memberships/MembershipDialogs';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Skeleton } from '@/components/shared/LoadingSkeleton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getInitials } from '@/lib/utils';

export function MemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { gym } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data, isLoading, isError } = useMemberProfile(id);
  const archiveMutation = useArchiveMember();
  const photoMutation = useUploadMemberPhoto(id ?? '');

  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [extendOpen, setExtendOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      await photoMutation.mutateAsync(file);
      toast.success('Member photo updated');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to upload photo');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="text-base font-semibold text-ink">Member not found</p>
        <p className="text-sm text-ink-muted">
          This member record does not exist in your gym workspace.
        </p>
        <div>
          <Button variant="outline" onClick={() => navigate('/members')}>
            <ArrowLeft className="h-4 w-4" />
            Back to Members
          </Button>
        </div>
      </Card>
    );
  }

  const {
    member,
    currentMembership,
    outstandingBalance,
    membershipHistory,
    renewalHistory,
    paymentHistory,
    activityTimeline,
  } = data;

  const canAssignNew =
    !currentMembership ||
    currentMembership.status === 'EXPIRED' ||
    currentMembership.status === 'CANCELLED';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => navigate('/members')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink w-fit cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Members
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Edit3 className="h-4 w-4" />
            Edit Details
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setArchiveConfirmOpen(true)}
          >
            {member.isArchived ? (
              <>
                <RotateCcw className="h-4 w-4 text-tone-success-fg" />
                Restore
              </>
            ) : (
              <>
                <Archive className="h-4 w-4 text-ink-muted" />
                Archive
              </>
            )}
          </Button>
          {canAssignNew && !member.isArchived ? (
            <Button size="sm" onClick={() => setAssignOpen(true)}>
              <CalendarPlus className="h-4 w-4" />
              Assign Membership
            </Button>
          ) : null}
        </div>
      </div>

      {/* Member Header + Current Membership Overview */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardContent className="space-y-4">
            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                {member.profilePhotoUrl ? (
                  <img
                    src={member.profilePhotoUrl}
                    alt={member.fullName}
                    className="h-16 w-16 rounded-full object-cover border border-brand-soft-border ring-2 ring-brand/25"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-brand-soft-border bg-brand-soft font-display text-lg font-bold text-brand-soft-fg ring-2 ring-brand/20">
                    {getInitials(member.fullName)}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload photo"
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface text-ink-muted shadow-sm hover:text-ink cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold text-ink truncate">
                    {member.fullName}
                  </h1>
                  {member.isArchived ? <StatusBadge status="ARCHIVED" /> : null}
                </div>
                <p className="text-xs font-medium text-ink-muted tabular-nums mt-0.5">
                  {member.memberCode} • Joined {formatDateIN(member.joiningDate)}
                </p>
                {gym?.enabledFeatures?.whatsapp !== false ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-surface-subtle border border-line px-2 py-0.5 text-xs text-ink-body">
                      <MessageSquare className="h-3 w-3" />
                      WhatsApp:{' '}
                      {member.whatsappOptIn && !member.whatsappOptedOut ? 'Opted In' : 'Opted Out'}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-line-subtle pt-4 text-sm">
              <div className="flex items-center gap-2.5 text-ink-body">
                <Phone className="h-4 w-4 text-ink-subtle" />
                <span className="tabular-nums">{formatPhoneDisplay(member.phone)}</span>
              </div>
              {member.email ? (
                <div className="flex items-center gap-2.5 text-ink-body">
                  <Mail className="h-4 w-4 text-ink-subtle" />
                  <span>{member.email}</span>
                </div>
              ) : null}
              {member.address ? (
                <div className="flex items-start gap-2.5 text-ink-body">
                  <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-ink-subtle" />
                  <span>{member.address}</span>
                </div>
              ) : null}
              {member.emergencyContactName || member.emergencyContactPhone ? (
                <div className="flex items-start gap-2.5 text-ink-body">
                  <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0 text-ink-subtle" />
                  <span>
                    Emergency: {member.emergencyContactName || 'Contact'}{' '}
                    {member.emergencyContactPhone
                      ? `(${formatPhoneDisplay(member.emergencyContactPhone)})`
                      : ''}
                  </span>
                </div>
              ) : null}
            </div>

            {member.notes ? (
              <div className="rounded-lg bg-surface-subtle border border-line p-3 text-xs text-ink-muted">
                <p className="font-medium text-ink mb-1">Notes</p>
                <p className="whitespace-pre-wrap">{member.notes}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Current Membership & Balance</CardTitle>
            </div>
            {currentMembership ? <StatusBadge status={currentMembership.status} /> : null}
          </CardHeader>
          <CardContent className="space-y-5">
            {currentMembership ? (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-ink-muted">Plan</p>
                    <p className="mt-1 font-semibold text-ink">
                      {currentMembership.planNameSnapshot}
                    </p>
                    <p className="text-xs text-ink-muted">{currentMembership.durationLabelSnapshot}</p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted">Validity</p>
                    <p className="mt-1 text-sm font-medium text-ink tabular-nums">
                      {formatDateIN(currentMembership.startDate)}
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      to {formatDateIN(currentMembership.expiryDate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted">Paid / Total</p>
                    <p className="mt-1 text-sm font-semibold text-ink tabular-nums">
                      {formatCurrency(currentMembership.paidAmount, gym?.currency)} /{' '}
                      {formatCurrency(currentMembership.finalAmount, gym?.currency)}
                    </p>
                    <div className="mt-1">
                      <StatusBadge status={currentMembership.paymentStatus} />
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted">Outstanding</p>
                    <p
                      className={`mt-1 text-base font-semibold tabular-nums ${
                        outstandingBalance > 0 ? 'text-tone-warning-fg' : 'text-tone-success-fg'
                      }`}
                    >
                      {formatCurrency(outstandingBalance, gym?.currency)}
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      {currentMembership.daysRemaining >= 0
                        ? `${currentMembership.daysRemaining}d remaining`
                        : `Expired ${Math.abs(currentMembership.daysRemaining)}d ago`}
                    </p>
                  </div>
                </div>

                {currentMembership.finalAmount > 0 ? (
                  <div className="space-y-1.5 rounded-xl border border-line bg-surface-subtle p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink-muted">Payment Settlement</span>
                      <span className="font-semibold text-ink tabular-nums">
                        {Math.min(
                          100,
                          Math.round(
                            (currentMembership.paidAmount / currentMembership.finalAmount) * 100,
                          ),
                        )}
                        % settled
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-line">
                      <div
                        className="h-full rounded-full bg-brand transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              Math.round(
                                (currentMembership.paidAmount / currentMembership.finalAmount) *
                                  100,
                              ),
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : null}

                {!member.isArchived ? (
                  <div className="flex flex-wrap items-center gap-2 border-t border-line-subtle pt-4">
                    <Button size="sm" onClick={() => setRenewOpen(true)}>
                      <RefreshCw className="h-4 w-4" />
                      Renew
                    </Button>
                    {currentMembership.status !== 'CANCELLED' ? (
                      <>
                        <Button variant="outline" size="sm" onClick={() => setExtendOpen(true)}>
                          Extend Days
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setUpgradeOpen(true)}>
                          <ArrowUpRight className="h-4 w-4" />
                          Change / Upgrade
                        </Button>
                      </>
                    ) : null}
                    {currentMembership.outstandingBalance > 0 &&
                    gym?.enabledFeatures?.payments !== false ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          navigate(
                            `/payments?action=new&membershipId=${currentMembership.id}`,
                          )
                        }
                      >
                        Collect Due ({formatCurrency(currentMembership.outstandingBalance, gym?.currency)})
                      </Button>
                    ) : null}
                    {currentMembership.status !== 'CANCELLED' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-tone-danger-fg hover:text-tone-danger-fg"
                        onClick={() => setCancelOpen(true)}
                      >
                        Cancel Plan
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="py-6 text-center space-y-3">
                <p className="text-sm text-ink-muted">
                  No membership plan has been assigned to {member.fullName} yet.
                </p>
                {!member.isArchived ? (
                  <Button size="sm" onClick={() => setAssignOpen(true)}>
                    <CalendarPlus className="h-4 w-4" />
                    Assign First Plan
                  </Button>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Profile Detail Tabs */}
      <Tabs defaultValue="memberships">
        <TabsList>
          <TabsTrigger value="memberships">
            Memberships ({membershipHistory.length})
          </TabsTrigger>
          <TabsTrigger value="payments">
            Payments ({paymentHistory.length})
          </TabsTrigger>
          <TabsTrigger value="renewals">
            Renewals & Changes ({renewalHistory.length})
          </TabsTrigger>
          <TabsTrigger value="timeline">
            Activity Timeline ({activityTimeline.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="memberships">
          <Card className="overflow-hidden">
            {membershipHistory.length === 0 ? (
              <CardContent className="text-sm text-ink-muted text-center py-8">
                No membership history recorded.
              </CardContent>
            ) : (
              <div className="divide-y divide-line-subtle">
                {membershipHistory.map((ms) => (
                  <div
                    key={ms.id}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-5 py-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink">{ms.planNameSnapshot}</span>
                        <StatusBadge status={ms.status} />
                        <span className="rounded bg-surface-subtle border border-line px-1.5 py-0.5 text-[11px] font-medium text-ink-muted">
                          {ms.actionType}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-ink-muted tabular-nums">
                        {formatDateIN(ms.startDate)} → {formatDateIN(ms.expiryDate)} ({ms.durationLabelSnapshot})
                      </p>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums text-sm">
                      <span>
                        Paid {formatCurrency(ms.paidAmount, gym?.currency)} /{' '}
                        {formatCurrency(ms.finalAmount, gym?.currency)}
                      </span>
                      <StatusBadge status={ms.paymentStatus} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card className="overflow-hidden">
            {paymentHistory.length === 0 ? (
              <CardContent className="text-sm text-ink-muted text-center py-8">
                No payments recorded yet.
              </CardContent>
            ) : (
              <div className="divide-y divide-line-subtle">
                {paymentHistory.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between px-5 py-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink tabular-nums">
                          {p.receiptNumber}
                        </span>
                        <StatusBadge status={p.status} />
                        {p.type === 'REFUND' ? (
                          <span className="text-xs font-medium text-tone-danger-fg">REFUND</span>
                        ) : null}
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">
                        {p.planName} • {p.paymentMethod.replaceAll('_', ' ')} •{' '}
                        {formatDateTimeIN(p.paymentDate, gym?.timezone)}
                      </p>
                    </div>
                    <div className="font-semibold tabular-nums text-ink">
                      {p.type === 'REFUND' ? '−' : '+'}
                      {formatCurrency(p.amount, gym?.currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="renewals">
          <Card className="overflow-hidden">
            {renewalHistory.length === 0 ? (
              <CardContent className="text-sm text-ink-muted text-center py-8">
                No renewals, extensions, or plan upgrades recorded yet.
              </CardContent>
            ) : (
              <div className="divide-y divide-line-subtle">
                {renewalHistory.map((r) => (
                  <div key={r.id} className="px-5 py-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-ink">
                        {r.actionType} — {r.planNameSnapshot}
                      </p>
                      <p className="text-xs text-ink-muted tabular-nums">
                        {formatDateIN(r.startDate)} → {formatDateIN(r.expiryDate)}
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="timeline">
          <Card className="overflow-hidden">
            {activityTimeline.length === 0 ? (
              <CardContent className="text-sm text-ink-muted text-center py-8">
                No activity recorded.
              </CardContent>
            ) : (
              <div className="divide-y divide-line-subtle">
                {activityTimeline.map((ev) => (
                  <div key={ev.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-ink">{ev.title}</p>
                      <p className="text-xs text-ink-muted">{ev.description}</p>
                    </div>
                    <span className="text-xs text-ink-subtle whitespace-nowrap tabular-nums">
                      {formatDateTimeIN(ev.timestamp, gym?.timezone)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <MemberFormDialog open={editOpen} onOpenChange={setEditOpen} existingMember={member} />
      <AssignMembershipDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        memberId={member.id}
        memberName={member.fullName}
      />
      {currentMembership ? (
        <>
          <RenewMembershipDialog
            open={renewOpen}
            onOpenChange={setRenewOpen}
            membership={currentMembership}
            memberName={member.fullName}
          />
          <ExtendMembershipDialog
            open={extendOpen}
            onOpenChange={setExtendOpen}
            membership={currentMembership}
          />
          <UpgradeMembershipDialog
            open={upgradeOpen}
            onOpenChange={setUpgradeOpen}
            membership={currentMembership}
            memberName={member.fullName}
          />
          <CancelMembershipDialog
            open={cancelOpen}
            onOpenChange={setCancelOpen}
            membership={currentMembership}
          />
        </>
      ) : null}

      <ConfirmDialog
        open={archiveConfirmOpen}
        onOpenChange={setArchiveConfirmOpen}
        title={member.isArchived ? 'Restore Member' : 'Archive Member'}
        description={
          member.isArchived
            ? `Restore ${member.fullName} to active members?`
            : `Archive ${member.fullName}? Financial and membership history remains intact.`
        }
        confirmLabel={member.isArchived ? 'Restore' : 'Archive'}
        variant={member.isArchived ? 'default' : 'destructive'}
        isPending={archiveMutation.isPending}
        onConfirm={async () => {
          await archiveMutation.mutateAsync({ id: member.id, archive: !member.isArchived });
          toast.success(member.isArchived ? 'Member restored' : 'Member archived');
          setArchiveConfirmOpen(false);
        }}
      />
    </div>
  );
}
