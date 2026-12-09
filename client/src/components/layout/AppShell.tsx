import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Download, LogOut, Moon, Sun } from 'lucide-react';
import { preloadRouteChunk } from '@/routes/routeLoaders';
import { useAuth } from '@/contexts/AuthContext';
import { usePwa } from '@/contexts/PwaContext';
import { useTheme } from '@/contexts/ThemeContext';
import { AppSidebar, SidebarContent } from '@/components/layout/AppSidebar';
import { TopHeader } from '@/components/layout/TopHeader';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { filterEnabledNavItems, NAV_ITEMS } from '@/components/layout/navigation';
import { InstallAppBanner } from '@/components/shared/InstallAppPrompt';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { cn, getInitials } from '@/lib/utils';

export function AppShell() {
  const { isAuthenticated, isSuperAdmin, isLoading, user, gym, logout } = useAuth();
  const { isStandalone, triggerInstall } = usePwa();
  const { isDark, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    if (!isAuthenticated || isSuperAdmin) return;
    const warmRoutes = () => {
      preloadRouteChunk('/');
      preloadRouteChunk('/members');
      preloadRouteChunk('/expiries');
      preloadRouteChunk('/plans');
      preloadRouteChunk('/payments');
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warmRoutes, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmRoutes, 400);
    return () => window.clearTimeout(timer);
  }, [isAuthenticated, isSuperAdmin]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand" />
          <p className="text-sm text-ink-muted">Loading GymPulse workspace...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (isSuperAdmin) {
    return <Navigate to="/super-admin" replace />;
  }

  const visibleNavItems = filterEnabledNavItems(NAV_ITEMS, gym?.enabledFeatures);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppSidebar />

      {/* Tablet Navigation Drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="p-0">
          <SidebarContent onNavigate={() => setDrawerOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* Native Mobile Bottom Sheet Menu */}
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
                <p className="text-xs text-ink-muted truncate">
                  {gym?.name} • {user?.role}
                </p>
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

          <div className="grid grid-cols-2 gap-2.5">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-sm font-medium transition-all active:scale-[0.98]',
                      isActive
                        ? 'border-brand bg-brand-soft text-brand-soft-fg'
                        : 'border-line bg-surface-subtle text-ink hover:bg-surface-hover',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </div>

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
        <TopHeader onOpenMobileMenu={() => setDrawerOpen(true)} />
        <main className="flex-1 px-3.5 py-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5 md:pb-8 max-w-[1440px] w-full mx-auto">
          <InstallAppBanner />
          <Outlet />
        </main>
      </div>

      <MobileBottomNav onOpenMore={() => setMoreOpen(true)} />
    </div>
  );
}
