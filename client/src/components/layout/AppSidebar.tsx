import { NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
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
      <div className="flex h-16 items-center gap-3 border-b border-line px-4">
        {gym?.logoUrl ? (
          <img
            src={gym.logoUrl}
            alt={gym.name}
            className="h-9 w-9 shrink-0 rounded-xl object-cover border border-line"
          />
        ) : (
          <img
            src="/icons/icon-192.png"
            alt="GymPulse"
            className="h-9 w-9 shrink-0 rounded-xl border border-line shadow-sm"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="font-display text-sm font-bold tracking-tight text-ink">GymPulse</p>
            <span className="rounded-full border border-brand-soft-border bg-brand-soft px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-brand-soft-fg">
              {gym?.subscriptionTier || 'PRO'}
            </span>
          </div>
          <p className="truncate text-[11px] text-ink-muted">{gym?.name || 'Gym Workspace'}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        <div className="space-y-1">
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-subtle">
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
                    'flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition-all',
                    isActive
                      ? 'border-brand-soft-border bg-brand-soft text-brand-soft-fg shadow-[inset_3px_0_0_var(--fl-primary)] font-semibold'
                      : 'border-transparent text-ink-muted hover:bg-surface-hover hover:text-ink',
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
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-subtle">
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
                    'flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition-all',
                    isActive
                      ? 'border-brand-soft-border bg-brand-soft text-brand-soft-fg shadow-[inset_3px_0_0_var(--fl-primary)] font-semibold'
                      : 'border-transparent text-ink-muted hover:bg-surface-hover hover:text-ink',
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
        <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-soft-border bg-brand-soft text-xs font-bold text-brand-soft-fg">
              {getInitials(user?.fullName)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink">{user?.fullName}</p>
              <p className="truncate text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                {user?.role}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-ink-muted hover:bg-surface-hover hover:text-tone-danger-fg cursor-pointer"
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
