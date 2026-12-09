import { useNavigate } from 'react-router-dom';
import { Menu, Plus, UserPlus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { InstallAppButton } from '@/components/shared/InstallAppPrompt';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { Button } from '@/components/ui/button';

interface TopHeaderProps {
  onOpenMobileMenu: () => void;
}

export function TopHeader({ onOpenMobileMenu }: TopHeaderProps) {
  const { gym } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-20 flex h-14 sm:h-16 items-center justify-between gap-2.5 border-b border-line bg-surface/90 backdrop-blur-xl px-3.5 sm:px-6 no-print">
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="hidden md:inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-xl border border-line text-ink hover:bg-surface-hover cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Native Mobile App Header Brand */}
        <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
          {gym?.logoUrl ? (
            <img
              src={gym.logoUrl}
              alt={gym.name}
              className="h-8 w-8 shrink-0 rounded-xl object-cover border border-line"
            />
          ) : (
            <img
              src="/icons/icon-192.png"
              alt="GymPulse"
              className="h-8 w-8 shrink-0 rounded-xl border border-line shadow-sm"
            />
          )}
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-ink truncate leading-tight">
              {gym?.name || 'GymPulse'}
            </p>
            <p className="text-[10px] text-ink-muted truncate leading-tight md:hidden">
              GymPulse Studio
            </p>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-2.5 min-w-0">
          <span className="h-2 w-2 rounded-full bg-tone-success-fg shrink-0" />
          <span className="font-display text-sm font-semibold text-ink truncate">{gym?.name}</span>
          {gym?.city ? (
            <span className="rounded-full border border-line bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-ink-muted truncate">
              {gym.city}
            </span>
          ) : null}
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
        <ThemeToggle className="h-8 w-8 sm:h-9 sm:w-9 rounded-full sm:rounded-xl" />
        {gym?.enabledFeatures?.payments !== false ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/payments?action=new')}
            className="hidden sm:inline-flex"
          >
            <Plus className="h-4 w-4" />
            Record Payment
          </Button>
        ) : null}
        {gym?.enabledFeatures?.members !== false ? (
          <Button
            size="sm"
            aria-label="Add Member"
            onClick={() => navigate('/members?action=new')}
            className="h-8 px-2.5 sm:h-9 sm:px-3.5 rounded-full sm:rounded-lg"
          >
            <UserPlus className="h-4 w-4" />
            <span className="hidden sm:inline">Add Member</span>
          </Button>
        ) : null}
      </div>
    </header>
  );
}
