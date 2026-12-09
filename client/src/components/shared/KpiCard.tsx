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
  default: 'bg-brand-soft text-brand-soft-fg border-brand-soft-border',
  success: 'bg-tone-success-bg text-tone-success-fg border-tone-success-border',
  warning: 'bg-tone-warning-bg text-tone-warning-fg border-tone-warning-border',
  danger: 'bg-tone-danger-bg text-tone-danger-fg border-tone-danger-border',
} as const;

const accentTopClasses = {
  default: 'from-brand/55 via-brand/15 to-transparent',
  success: 'from-tone-success-fg/55 via-tone-success-fg/15 to-transparent',
  warning: 'from-tone-warning-fg/55 via-tone-warning-fg/15 to-transparent',
  danger: 'from-tone-danger-fg/55 via-tone-danger-fg/15 to-transparent',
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
        'relative overflow-hidden rounded-2xl sm:rounded-xl p-3.5 sm:p-5 text-left transition-all duration-200',
        onClick &&
          'hover:-translate-y-0.5 hover:border-brand-soft-border active:scale-[0.99] cursor-pointer w-full',
      )}
    >
      <div
        aria-hidden="true"
        className={cn('absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r', accentTopClasses[tone])}
      />
      <Component
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        className="flex w-full items-start justify-between gap-2.5 text-left"
      >
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs font-semibold text-ink-muted uppercase tracking-[0.06em] truncate">
            {label}
          </p>
          <p className="mt-1.5 sm:mt-2 font-display text-xl sm:text-[26px] font-bold text-ink tracking-tight tabular-nums truncate leading-none">
            {value}
          </p>
          {sublabel ? (
            <p className="mt-1.5 text-[11px] sm:text-xs text-ink-muted truncate">{sublabel}</p>
          ) : null}
        </div>
        <div
          className={cn(
            'flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl border',
            iconToneClasses[tone],
          )}
        >
          <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
        </div>
      </Component>
    </Card>
  );
}
