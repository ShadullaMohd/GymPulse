import type React from 'react';
import { Navigate } from 'react-router-dom';
import { CheckCircle2, Dumbbell } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { InstallAppButton } from '@/components/shared/InstallAppPrompt';
import { ThemeToggle } from '@/components/shared/ThemeToggle';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

const HIGHLIGHTS = [
  'Replace manual paper registers with real-time member & expiry tracking',
  'Record partial, UPI, cash & bank payments with printable GST-ready receipts',
  'Automate WhatsApp expiry reminders and daily owner summaries',
];

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const { isAuthenticated, isSuperAdmin, isLoading } = useAuth();

  if (!isLoading && isAuthenticated) {
    return <Navigate to={isSuperAdmin ? '/super-admin' : '/'} replace />;
  }

  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-12">
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-brand-panel border-r border-line p-10 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 border border-white/15">
            <Dumbbell className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight">GymPulse</p>
            <p className="text-xs text-white/70">Run Your Gym. Not Your Register.</p>
          </div>
        </div>

        <div className="space-y-6 max-w-md">
          <h2 className="text-2xl font-semibold tracking-tight leading-snug">
            Modern gym operations built for fitness owners across India.
          </h2>
          <ul className="space-y-3.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-white/85">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-white/55">
          Built for INR billing, DD/MM/YYYY clarity, and Asia/Kolkata scheduling.
        </p>
      </div>

      <div className="relative flex min-h-screen items-center justify-center p-4 sm:p-8 lg:col-span-7">
        <div className="absolute right-4 top-4 sm:right-6 sm:top-6 flex items-center gap-2">
          <InstallAppButton
            label="Install Now"
            variant="secondary"
            className="h-9 rounded-full px-3 text-xs font-semibold"
          />
          <ThemeToggle className="h-9 w-9 rounded-full sm:rounded-lg" />
        </div>

        <div className="w-full max-w-md space-y-5 pt-10 sm:pt-0">
          <div className="flex items-center gap-2.5 lg:hidden">
            <img
              src="/icons/icon-192.png"
              alt="GymPulse"
              className="h-9 w-9 rounded-xl border border-line"
            />
            <div>
              <p className="text-sm font-semibold text-ink">GymPulse</p>
              <p className="text-[11px] text-ink-muted">Run Your Gym. Not Your Register.</p>
            </div>
          </div>

          <div className="rounded-2xl sm:rounded-xl border border-line bg-surface p-6 sm:p-8 shadow-[0_1px_3px_rgba(16,24,40,0.08)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.35)]">
            <div className="mb-6">
              <h1 className="text-xl font-semibold text-ink tracking-tight">{title}</h1>
              <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
