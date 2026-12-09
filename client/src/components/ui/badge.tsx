import * as React from 'react';
import { cn } from '@/lib/utils';

const badgeStyles = {
  neutral: 'bg-tone-neutral-bg text-tone-neutral-fg border-tone-neutral-border',
  navy: 'bg-brand-soft text-brand-soft-fg border-brand-soft-border',
  success: 'bg-tone-success-bg text-tone-success-fg border-tone-success-border',
  warning: 'bg-tone-warning-bg text-tone-warning-fg border-tone-warning-border',
  danger: 'bg-tone-danger-bg text-tone-danger-fg border-tone-danger-border',
} as const;

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: keyof typeof badgeStyles;
}

export function Badge({ className, tone = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap',
        badgeStyles[tone],
        className,
      )}
      {...props}
    />
  );
}
