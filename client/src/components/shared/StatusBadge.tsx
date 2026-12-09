import { Badge, type BadgeProps } from '@/components/ui/badge';

const STATUS_MAP: Record<string, { label: string; tone: BadgeProps['tone'] }> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  EXPIRING_SOON: { label: 'Expiring Soon', tone: 'warning' },
  EXPIRED: { label: 'Expired', tone: 'danger' },
  UPCOMING: { label: 'Upcoming', tone: 'navy' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  PAID: { label: 'Paid', tone: 'success' },
  PARTIAL: { label: 'Partial', tone: 'warning' },
  UNPAID: { label: 'Unpaid', tone: 'danger' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  PENDING: { label: 'Pending', tone: 'warning' },
  FAILED: { label: 'Failed', tone: 'danger' },
  SENT: { label: 'Sent', tone: 'success' },
  DELIVERED: { label: 'Delivered', tone: 'success' },
  READ: { label: 'Read', tone: 'navy' },
  QUEUED: { label: 'Queued', tone: 'neutral' },
  SKIPPED: { label: 'Skipped', tone: 'neutral' },
  INACTIVE: { label: 'Inactive', tone: 'neutral' },
  NO_PLAN: { label: 'No Plan', tone: 'neutral' },
  ARCHIVED: { label: 'Archived', tone: 'neutral' },
};

export function StatusBadge({
  status,
  labelOverride,
}: {
  status: string;
  labelOverride?: string;
}) {
  const cfg = STATUS_MAP[status] ?? { label: status.replaceAll('_', ' '), tone: 'neutral' as const };
  return <Badge tone={cfg.tone}>{labelOverride ?? cfg.label}</Badge>;
}
