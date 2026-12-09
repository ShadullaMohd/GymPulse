import { CheckCircle2, Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePwa } from '@/contexts/PwaContext';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface InstallAppButtonProps {
  label?: string;
  size?: 'sm' | 'default' | 'lg';
  variant?: 'default' | 'secondary' | 'outline' | 'ghost';
  className?: string;
}

export function InstallAppButton({
  label = 'Install Now',
  size = 'sm',
  variant = 'outline',
  className,
}: InstallAppButtonProps) {
  const { isStandalone, triggerInstall } = usePwa();

  if (isStandalone) return null;

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      onClick={() => void triggerInstall()}
      className={cn('gap-1.5', className)}
    >
      <Download className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </Button>
  );
}

export function InstallAppBanner() {
  const { isStandalone, isBannerDismissed, dismissBanner, triggerInstall } = usePwa();

  if (isStandalone || isBannerDismissed) return null;

  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-brand-soft-border bg-brand-soft/75 px-3.5 py-2.5 text-ink shadow-sm md:hidden no-print">
      <div className="flex min-w-0 items-center gap-2.5">
        <img
          src="/icons/icon-192.png"
          alt="GymPulse App"
          className="h-10 w-10 shrink-0 rounded-xl border border-line object-cover shadow-sm"
        />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink truncate">GymPulse App</p>
          <p className="text-[11px] text-ink-muted truncate">
            Fast 1-tap home screen launch
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          size="sm"
          className="h-8 rounded-full px-3 text-xs font-semibold"
          onClick={() => void triggerInstall()}
        >
          <Download className="h-3.5 w-3.5" />
          Install Now
        </Button>
        <button
          type="button"
          onClick={dismissBanner}
          aria-label="Dismiss install banner"
          className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-surface-hover hover:text-ink cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function InstallAppSheet() {
  const { installSheetOpen, setInstallSheetOpen, canPromptInstall, isIos, triggerInstall } =
    usePwa();

  return (
    <Dialog open={installSheetOpen} onOpenChange={setInstallSheetOpen}>
      <DialogContent maxWidthClass="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="GymPulse"
              className="h-12 w-12 rounded-2xl border border-line shadow-sm"
            />
            <div>
              <DialogTitle>Install GymPulse App</DialogTitle>
              <DialogDescription>
                Add GymPulse to your home screen for a Play Store-style full-screen experience.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          {canPromptInstall ? (
            <div className="rounded-xl border border-brand-soft-border bg-brand-soft/60 p-4 space-y-3">
              <p className="text-xs font-medium text-ink">
                Your browser supports instant 1-tap app installation.
              </p>
              <Button className="w-full" onClick={() => void triggerInstall()}>
                <Download className="h-4 w-4" />
                Install GymPulse Now
              </Button>
            </div>
          ) : isIos ? (
            <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                iPhone / iPad (Safari)
              </p>
              <div className="flex items-start gap-2.5 text-xs text-ink-body">
                <Share className="h-4 w-4 shrink-0 text-brand dark:text-brand-soft-fg mt-0.5" />
                <span>
                  1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-xs text-ink-body">
                <Smartphone className="h-4 w-4 shrink-0 text-brand dark:text-brand-soft-fg mt-0.5" />
                <span>
                  2. Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
                  <strong>Add</strong>.
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Android Chrome / Desktop Browser
              </p>
              <div className="flex items-start gap-2.5 text-xs text-ink-body">
                <MoreVertical className="h-4 w-4 shrink-0 text-brand dark:text-brand-soft-fg mt-0.5" />
                <span>
                  1. On Android Chrome, tap the <strong>⋮ Menu</strong> button at top-right and
                  choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-xs text-ink-body">
                <Download className="h-4 w-4 shrink-0 text-brand dark:text-brand-soft-fg mt-0.5" />
                <span>
                  2. On Desktop Chrome or Edge, click the <strong>Install GymPulse</strong> icon in
                  the browser address bar.
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-ink-muted">
            <div className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-tone-success-fg shrink-0" />
              <span>Full-screen app mode</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-tone-success-fg shrink-0" />
              <span>Fast home launcher</span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setInstallSheetOpen(false)}>
            Got It
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
