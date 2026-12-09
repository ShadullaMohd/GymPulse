import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface KpiCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: LucideIcon;
  tone?: 'default' | 'success' | 'warning' | 'danger';
  onClick?: () => void;
}

const iconToneClasses = {
  default: 'bg-brand-soft text-brand-soft-fg',
  success: 'bg-tone-success-bg text-tone-success-fg',
  warning: 'bg-tone-warning-bg text-tone-warning-fg',
  danger: 'bg-tone-danger-bg text-tone-danger-fg',
} as const;

export function KpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'default',
  onClick,
}: KpiCardProps) {
  const Component = onClick ? 'button' : 'div';
  return (
    <Card
      className={cn(
        'rounded-2xl sm:rounded-xl p-3.5 sm:p-5 text-left transition-all',
        onClick && 'hover:border-ink-subtle active:scale-[0.99] cursor-pointer w-full',
      )}
    >
      <Component
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        className="flex w-full items-start justify-between gap-2.5 text-left"
      >
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-ink-muted uppercase tracking-wider truncate">
            {label}
          </p>
          <p className="mt-1.5 sm:mt-2 text-lg sm:text-2xl font-semibold text-ink tracking-tight tabular-nums truncate">
            {value}
          </p>
          {sublabel ? (
            <p className="mt-1 text-[11px] sm:text-xs text-ink-muted truncate">{sublabel}</p>
          ) : null}
        </div>
        <div
          className={cn(
            'flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl sm:rounded-lg',
            iconToneClasses[tone],
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
      </Component>
    </Card>
  );
}
