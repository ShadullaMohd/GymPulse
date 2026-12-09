import { NavLink } from 'react-router-dom';
import { LayoutGrid } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { filterEnabledNavItems, NAV_ITEMS } from '@/components/layout/navigation';

interface MobileBottomNavProps {
  onOpenMore: () => void;
}

export function MobileBottomNav({ onOpenMore }: MobileBottomNavProps) {
  const { gym } = useAuth();
  const visible = filterEnabledNavItems(NAV_ITEMS, gym?.enabledFeatures);
  const primaryTabs = visible.slice(0, 4);

  return (
    <nav
      aria-label="Mobile navigation"
      style={{ gridTemplateColumns: `repeat(${primaryTabs.length + 1}, minmax(0, 1fr))` }}
      className="fixed inset-x-0 bottom-0 z-30 grid border-t border-line bg-surface/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden no-print"
    >
      {primaryTabs.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-transform active:scale-95',
                isActive ? 'text-brand dark:text-brand-soft-fg font-semibold' : 'text-ink-muted',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'flex h-7 w-12 items-center justify-center rounded-full border transition-all',
                    isActive
                      ? 'border-brand-soft-border bg-brand-soft text-brand-soft-fg shadow-sm'
                      : 'border-transparent bg-transparent',
                  )}
                >
                  <Icon className={cn('h-[18px] w-[18px]', isActive && 'stroke-[2.25]')} />
                </span>
                <span className="truncate max-w-full px-1">{item.label}</span>
              </>
            )}
          </NavLink>
        );
      })}
      <button
        type="button"
        onClick={onOpenMore}
        className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-ink-muted hover:text-ink transition-transform active:scale-95 cursor-pointer"
      >
        <span className="flex h-7 w-12 items-center justify-center rounded-full">
          <LayoutGrid className="h-[18px] w-[18px]" />
        </span>
        <span>More</span>
      </button>
    </nav>
  );
}
