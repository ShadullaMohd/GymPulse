import { useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Building2,
  Download,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Shield,
  Sun,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usePwa } from '@/contexts/PwaContext';
import { useTheme } from '@/contexts/ThemeContext';
import { InstallAppBanner, InstallAppButton } from '@/components/shared/InstallAppPrompt';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { cn, getInitials } from '@/lib/utils';

const ADMIN_NAV = [
  { label: 'Overview', to: '/super-admin', icon: LayoutDashboard, end: true },
  { label: 'Gyms', to: '/super-admin/gyms', icon: Building2, end: false },
  { label: 'Users', to: '/super-admin/users', icon: Users, end: false },
];

function SuperAdminSidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();

  return (
    <div className="flex h-full flex-col bg-surface text-ink">
      <div className="flex h-16 items-center gap-3 border-b border-line px-4">
        <img
          src="/icons/icon-192.png"
          alt="GymPulse"
          className="h-9 w-9 shrink-0 rounded-xl border border-line shadow-sm"
        />
        <div className="min-w-0">
          <p className="font-display text-sm font-bold tracking-tight text-ink">GymPulse Admin</p>
          <p className="truncate text-[11px] text-ink-muted">Platform Control Plane</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-5">
        <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-subtle">
          SaaS Administration
        </p>
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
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
                SUPER ADMIN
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

export function SuperAdminShell() {
  const { isAuthenticated, isSuperAdmin, isLoading, user, logout } = useAuth();
  const { isStandalone, triggerInstall } = usePwa();
  const { isDark, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand" />
          <p className="text-sm text-ink-muted">Loading Super Admin Console...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isSuperAdmin) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-line">
        <SuperAdminSidebarContent />
      </aside>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="p-0">
          <SuperAdminSidebarContent onNavigate={() => setDrawerOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* Mobile Super Admin Account & Install Sheet */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4"
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-line" />

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-subtle p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-soft-fg">
                {getInitials(user?.fullName)}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink truncate">{user?.fullName}</p>
                <p className="text-xs text-ink-muted truncate">Platform Super Admin</p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink hover:bg-surface-hover cursor-pointer"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun className="h-4 w-4 text-[#FBBF24]" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          {!isStandalone ? (
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                void triggerInstall();
              }}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-brand-soft-border bg-brand-soft/80 px-4 py-3 text-left transition-transform active:scale-[0.99] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/icons/icon-192.png"
                  alt="GymPulse"
                  className="h-9 w-9 shrink-0 rounded-xl border border-line"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink">Install GymPulse App</p>
                  <p className="text-[11px] text-ink-muted truncate">
                    Launch directly from your home screen
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-brand-fg">
                <Download className="h-3.5 w-3.5" />
                Install Now
              </span>
            </button>
          ) : null}

          <Button
            variant="outline"
            className="w-full h-11 rounded-xl text-tone-danger-fg border-tone-danger-border hover:bg-tone-danger-bg"
            onClick={() => {
              setMoreOpen(false);
              void logout();
            }}
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </SheetContent>
      </Sheet>

      <div className="flex min-h-screen flex-col lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 sm:h-16 items-center justify-between gap-3 border-b border-line bg-surface/95 backdrop-blur-md px-3.5 sm:px-6 no-print">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="hidden md:inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-lg border border-line text-ink hover:bg-surface-hover cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-fg md:hidden">
                <Shield className="h-4 w-4" />
              </div>
              <span className="text-sm font-semibold text-ink truncate">GymPulse Super Admin</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <InstallAppButton
              label="Install Now"
              variant="secondary"
              className="h-8 rounded-full px-2.5 text-[11px] font-semibold md:hidden"
            />
            <InstallAppButton
              label="Install App"
              variant="outline"
              className="hidden md:inline-flex"
            />
            <ThemeToggle className="h-8 w-8 sm:h-9 sm:w-9 rounded-full sm:rounded-lg" />
          </div>
        </header>

        <main className="flex-1 px-3.5 py-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5 md:pb-8 max-w-[1440px] w-full mx-auto">
          <InstallAppBanner />
          <Outlet />
        </main>
      </div>

      {/* Native Mobile Bottom Tab Bar */}
      <nav
        aria-label="Super admin mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden no-print"
      >
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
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
                      'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                      isActive ? 'bg-brand-soft text-brand-soft-fg' : 'bg-transparent',
                    )}
                  >
                    <Icon className={cn('h-[18px] w-[18px]', isActive && 'stroke-[2.25]')} />
                  </span>
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-ink-muted hover:text-ink transition-transform active:scale-95 cursor-pointer"
        >
          <span className="flex h-7 w-12 items-center justify-center rounded-full">
            <LayoutGrid className="h-[18px] w-[18px]" />
          </span>
          <span>Account</span>
        </button>
      </nav>
    </div>
  );
}
