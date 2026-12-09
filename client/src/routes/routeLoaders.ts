import { lazy } from 'react';

export const loadForgotPasswordPage = () =>
  import('@/pages/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }));

export const loadResetPasswordPage = () =>
  import('@/pages/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }));

export const loadDashboardPage = () =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage }));

export const loadMembersPage = () =>
  import('@/pages/MembersPage').then((m) => ({ default: m.MembersPage }));

export const loadMemberDetailPage = () =>
  import('@/pages/MemberDetailPage').then((m) => ({ default: m.MemberDetailPage }));

export const loadPlansPage = () =>
  import('@/pages/PlansPage').then((m) => ({ default: m.PlansPage }));

export const loadExpiriesPage = () =>
  import('@/pages/ExpiriesPage').then((m) => ({ default: m.ExpiriesPage }));

export const loadPaymentsPage = () =>
  import('@/pages/PaymentsPage').then((m) => ({ default: m.PaymentsPage }));

export const loadReportsPage = () =>
  import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage }));

export const loadWhatsAppPage = () =>
  import('@/pages/WhatsAppPage').then((m) => ({ default: m.WhatsAppPage }));

export const loadSettingsPage = () =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }));

export const loadAuditLogsPage = () =>
  import('@/pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage }));

export const loadSuperAdminOverviewPage = () =>
  import('@/pages/superAdmin/SuperAdminOverviewPage').then((m) => ({
    default: m.SuperAdminOverviewPage,
  }));

export const loadSuperAdminGymsPage = () =>
  import('@/pages/superAdmin/SuperAdminGymsPage').then((m) => ({
    default: m.SuperAdminGymsPage,
  }));

export const loadSuperAdminGymDetailPage = () =>
  import('@/pages/superAdmin/SuperAdminGymDetailPage').then((m) => ({
    default: m.SuperAdminGymDetailPage,
  }));

export const loadSuperAdminUsersPage = () =>
  import('@/pages/superAdmin/SuperAdminUsersPage').then((m) => ({
    default: m.SuperAdminUsersPage,
  }));

export const ForgotPasswordPage = lazy(loadForgotPasswordPage);
export const ResetPasswordPage = lazy(loadResetPasswordPage);
export const DashboardPage = lazy(loadDashboardPage);
export const MembersPage = lazy(loadMembersPage);
export const MemberDetailPage = lazy(loadMemberDetailPage);
export const PlansPage = lazy(loadPlansPage);
export const ExpiriesPage = lazy(loadExpiriesPage);
export const PaymentsPage = lazy(loadPaymentsPage);
export const ReportsPage = lazy(loadReportsPage);
export const WhatsAppPage = lazy(loadWhatsAppPage);
export const SettingsPage = lazy(loadSettingsPage);
export const AuditLogsPage = lazy(loadAuditLogsPage);
export const SuperAdminOverviewPage = lazy(loadSuperAdminOverviewPage);
export const SuperAdminGymsPage = lazy(loadSuperAdminGymsPage);
export const SuperAdminGymDetailPage = lazy(loadSuperAdminGymDetailPage);
export const SuperAdminUsersPage = lazy(loadSuperAdminUsersPage);

const ROUTE_PREFETCHERS: Record<string, () => Promise<unknown>> = {
  '/': loadDashboardPage,
  '/members': loadMembersPage,
  '/expiries': loadExpiriesPage,
  '/plans': loadPlansPage,
  '/payments': loadPaymentsPage,
  '/reports': loadReportsPage,
  '/whatsapp': loadWhatsAppPage,
  '/settings': loadSettingsPage,
  '/audit-logs': loadAuditLogsPage,
  '/super-admin': loadSuperAdminOverviewPage,
  '/super-admin/gyms': loadSuperAdminGymsPage,
  '/super-admin/users': loadSuperAdminUsersPage,
};

export function preloadRouteChunk(routePath: string): void {
  const loader = ROUTE_PREFETCHERS[routePath];
  if (loader) {
    void loader().catch(() => undefined);
  }
}
