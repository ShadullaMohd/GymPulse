import { NavLink } from 'react-router-dom';
import { Dumbbell, LogOut } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn, getInitials } from '@/lib/utils';
import { filterEnabledNavItems, NAV_ITEMS } from '@/components/layout/navigation';

interface SidebarContentProps {
  onNavigate?: () => void;
}

export function SidebarContent({ onNavigate }: SidebarContentProps) {
  const { user, gym, logout } = useAuth();
  const visibleItems = filterEnabledNavItems(NAV_ITEMS, gym?.enabledFeatures);
  const coreItems = visibleItems.filter((i) => i.section === 'core');
  const systemItems = visibleItems.filter((i) => i.section === 'system');

  return (
    <div className="flex h-full flex-col bg-surface text-ink">
      <div className="flex h-16 items-center gap-2.5 border-b border-line px-5">
        {gym?.logoUrl ? (
          <img
            src={gym.logoUrl}
            alt={gym.name}
            className="h-8 w-8 rounded-lg object-cover border border-line"
          />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-brand-fg">
            <Dumbbell className="h-4 w-4" />
          </div>
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-tight text-ink">GymPulse</p>
          <p className="truncate text-[11px] text-ink-muted">{gym?.name || 'Gym Workspace'}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
            Operations
          </p>
          {coreItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-brand text-brand-fg'
                      : 'text-ink-muted hover:bg-surface-hover hover:text-ink',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>

        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
            Administration
          </p>
          {systemItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-brand text-brand-fg'
                      : 'text-ink-muted hover:bg-surface-hover hover:text-ink',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <div className="border-t border-line p-3">
        <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-soft-fg">
              {getInitials(user?.fullName)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-ink">{user?.fullName}</p>
              <p className="truncate text-[11px] text-ink-muted">{user?.role}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-md p-2 text-ink-muted hover:bg-surface-hover hover:text-tone-danger-fg cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppSidebar() {
  return (
    <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-line">
      <SidebarContent />
    </aside>
  );
}
