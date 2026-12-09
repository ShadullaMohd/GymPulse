import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl sm:rounded-lg text-sm font-medium transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-brand text-brand-fg hover:bg-brand-hover font-semibold shadow-[0_2px_10px_rgba(22,29,54,0.18),inset_0_1px_0_rgba(255,255,255,0.18)] dark:shadow-[0_2px_14px_rgba(223,192,104,0.22),inset_0_1px_0_rgba(255,255,255,0.36)]',
        secondary:
          'bg-brand-soft text-brand-soft-fg border border-brand-soft-border hover:brightness-95 dark:hover:brightness-110 font-medium',
        outline:
          'border border-line bg-surface text-ink hover:bg-surface-hover shadow-sm',
        ghost: 'text-ink-muted hover:bg-surface-hover hover:text-ink',
        destructive: 'bg-tone-danger-fg text-white hover:opacity-90 shadow-sm',
        link: 'text-brand dark:text-brand-soft-fg underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 px-3 text-xs',
        lg: 'h-11 px-5',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { buttonVariants };
