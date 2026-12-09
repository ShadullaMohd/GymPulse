import type React from 'react';
import { Navigate } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  IndianRupee,
  MessageSquare,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { InstallAppButton } from '@/components/shared/InstallAppPrompt';
import { ThemeToggle } from '@/components/shared/ThemeToggle';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

const CAPABILITIES = [
  {
    icon: Users,
    title: 'Zero Paper Registers',
    desc: 'Instant search, expiry alerts & member timelines',
  },
  {
    icon: IndianRupee,
    title: 'UPI & GST Receipts',
    desc: 'Track partial dues, refunds & branded PDF bills',
  },
  {
    icon: MessageSquare,
    title: 'WhatsApp Automation',
    desc: 'Automated renewal reminders & daily summaries',
  },
];

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const { isAuthenticated, isSuperAdmin, isLoading } = useAuth();

  if (!isLoading && isAuthenticated) {
    return <Navigate to={isSuperAdmin ? '/super-admin' : '/'} replace />;
  }

  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-12">
      {/* Left Brand & Live Product Showcase Panel (Desktop & Laptop 1024px+) */}
      <aside className="relative hidden lg:flex lg:col-span-6 flex-col justify-between overflow-hidden bg-brand-panel border-r border-line p-10 xl:p-12 text-white">
        {/* Subtle architectural grid + ambient royal spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(223,192,104,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(223,192,104,0.14) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#DFC068]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-[#D48B54]/14 blur-3xl"
        />

        {/* Brand Lockup */}
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="GymPulse"
              className="h-10 w-10 rounded-xl border border-[#DFC068]/30 shadow-lg"
            />
            <div>
              <div className="flex items-center gap-2">
                <p className="font-display text-lg font-bold tracking-tight text-white">GymPulse</p>
                <span className="rounded-full border border-[#DFC068]/40 bg-[#DFC068]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#F1D98C]">
                  Royal SaaS
                </span>
              </div>
              <p className="text-xs text-slate-300/80">Run Your Gym. Not Your Register.</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Cloud Isolated
          </div>
        </div>

        {/* Centerpiece Copy + Live Workspace Preview Card */}
        <div className="relative my-auto py-8 space-y-6 max-w-lg">
          <div className="space-y-2.5">
            <h2 className="text-2xl xl:text-3xl font-bold tracking-tight leading-snug text-white">
              Built for modern Indian gyms &amp; fitness studios.
            </h2>
            <p className="text-sm text-slate-300/85 leading-relaxed">
              Manage memberships, partial collections, expiry follow-ups, and automated WhatsApp
              outreach from one unified command center.
            </p>
          </div>

          {/* Executive Live Product Preview Card */}
          <div className="rounded-2xl border border-[#DFC068]/20 bg-[#0F1422]/95 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#DFC068]" />
                <span className="font-display text-xs font-semibold text-white">
                  Daily Studio Pulse
                </span>
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums">IST • Today</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Active</p>
                <p className="mt-1 font-display text-lg font-bold text-white tabular-nums">248</p>
                <p className="mt-0.5 flex items-center gap-1 text-[10px] text-emerald-400">
                  <TrendingUp className="h-3 w-3" /> +12%
                </p>
              </div>
              <div className="rounded-xl border border-[#DFC068]/25 bg-[#DFC068]/[0.06] p-3">
                <p className="text-[10px] uppercase tracking-wider text-[#F1D98C]/80">Collected</p>
                <p className="mt-1 font-display text-lg font-bold text-[#F1D98C] tabular-nums">
                  ₹28,500
                </p>
                <p className="mt-0.5 text-[10px] text-slate-400">UPI &amp; Cash</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Expiring</p>
                <p className="mt-1 font-display text-lg font-bold text-amber-300 tabular-nums">14</p>
                <p className="mt-0.5 text-[10px] text-slate-400">Next 7 days</p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate text-emerald-100">
                  WhatsApp renewal alert delivered • 2 days before expiry
                </span>
              </div>
              <span className="shrink-0 font-semibold text-emerald-300 text-[10px]">SENT</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div key={cap.title} className="space-y-1">
                  <div className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFC068]/25 bg-[#DFC068]/10 text-[#DFC068]">
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <p className="text-xs font-semibold text-white">{cap.title}</p>
                  <p className="text-[11px] leading-snug text-slate-400">{cap.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="relative flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-4">
          <span>INR Billing • DD/MM/YYYY • Asia/Kolkata</span>
          <span className="inline-flex items-center gap-1 text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-[#DFC068]" />
            Tenant Isolated
          </span>
        </div>
      </aside>

      {/* Right Sign-In Column (Mobile, Tablet & Desktop) */}
      <div className="relative flex min-h-screen flex-col justify-between overflow-hidden p-4 sm:p-6 lg:col-span-6 lg:p-10">
        {/* Subtle background ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-brand/10 blur-3xl lg:hidden"
        />

        {/* Top Bar (No overlap on any screen width) */}
        <header className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
            <img
              src="/icons/icon-192.png"
              alt="GymPulse"
              className="h-9 w-9 shrink-0 rounded-xl border border-line shadow-sm"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight text-ink truncate">GymPulse</p>
              <p className="text-[11px] text-ink-muted truncate">Run Your Gym. Not Your Register.</p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <InstallAppButton
              label="Install Now"
              variant="secondary"
              className="h-9 rounded-full px-3 text-xs font-semibold"
            />
            <ThemeToggle className="h-9 w-9 rounded-full sm:rounded-lg" />
          </div>
        </header>

        {/* Centered Form Card */}
        <main className="relative z-10 my-auto flex flex-col items-center justify-center py-6 sm:py-8">
          <div className="w-full max-w-[440px] space-y-5">
            <div className="rounded-2xl border border-line bg-surface p-5 sm:p-8 shadow-[0_6px_28px_rgba(16,24,40,0.06)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
              <div className="mb-6 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-soft-border bg-brand-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand-soft-fg mb-1">
                  <ShieldCheck className="h-3 w-3" />
                  Authorized Workspace
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">{title}</h1>
                <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">{subtitle}</p>
              </div>
              {children}
            </div>

            {/* Compact Trust Strip on Mobile & Tablet */}
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-ink-muted lg:hidden">
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1">
                <Users className="h-3 w-3 text-brand dark:text-brand-soft-fg" />
                Members &amp; Expiries
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1">
                <IndianRupee className="h-3 w-3 text-tone-success-fg" />
                UPI &amp; Receipts
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1">
                <MessageSquare className="h-3 w-3 text-brand dark:text-brand-soft-fg" />
                WhatsApp Alerts
              </span>
            </div>
          </div>
        </main>

        {/* Bottom Copyright */}
        <footer className="relative z-10 text-center text-[11px] text-ink-subtle">
          GymPulse Commercial SaaS • Encrypted Multi-Tenant Platform
        </footer>
      </div>
    </div>
  );
}
