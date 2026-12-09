import { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { SuperAdminShell } from '@/components/layout/SuperAdminShell';
import { RequireFeature } from '@/routes/RequireFeature';
import { LoginPage } from '@/pages/auth/LoginPage';
import {
  AuditLogsPage,
  DashboardPage,
  ExpiriesPage,
  ForgotPasswordPage,
  MemberDetailPage,
  MembersPage,
  PaymentsPage,
  PlansPage,
  ReportsPage,
  ResetPasswordPage,
  SettingsPage,
  SuperAdminGymDetailPage,
  SuperAdminGymsPage,
  SuperAdminOverviewPage,
  SuperAdminUsersPage,
  WhatsAppPage,
} from '@/routes/routeLoaders';

function RouteLoadingFallback() {
  return (
    <div className="space-y-4 py-2 animate-pulse" role="status" aria-label="Loading view">
      <div className="h-7 w-44 rounded-lg bg-surface-subtle" />
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="h-24 rounded-xl border border-line bg-surface" />
        <div className="h-24 rounded-xl border border-line bg-surface" />
        <div className="h-24 rounded-xl border border-line bg-surface hidden sm:block" />
        <div className="h-24 rounded-xl border border-line bg-surface hidden xl:block" />
      </div>
      <div className="h-64 rounded-xl border border-line bg-surface" />
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<Navigate to="/login" replace />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Super Admin Control Plane */}
          <Route path="/super-admin" element={<SuperAdminShell />}>
            <Route index element={<SuperAdminOverviewPage />} />
            <Route path="gyms" element={<SuperAdminGymsPage />} />
            <Route path="gyms/:id" element={<SuperAdminGymDetailPage />} />
            <Route path="users" element={<SuperAdminUsersPage />} />
            <Route path="*" element={<Navigate to="/super-admin" replace />} />
          </Route>

          {/* Tenant Gym Workspace */}
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route
              path="/members"
              element={
                <RequireFeature feature="members">
                  <MembersPage />
                </RequireFeature>
              }
            />
            <Route
              path="/members/:id"
              element={
                <RequireFeature feature="members">
                  <MemberDetailPage />
                </RequireFeature>
              }
            />
            <Route
              path="/expiries"
              element={
                <RequireFeature feature="expiries">
                  <ExpiriesPage />
                </RequireFeature>
              }
            />
            <Route
              path="/plans"
              element={
                <RequireFeature feature="plans">
                  <PlansPage />
                </RequireFeature>
              }
            />
            <Route
              path="/payments"
              element={
                <RequireFeature feature="payments">
                  <PaymentsPage />
                </RequireFeature>
              }
            />
            <Route
              path="/reports"
              element={
                <RequireFeature feature="reports">
                  <ReportsPage />
                </RequireFeature>
              }
            />
            <Route
              path="/whatsapp"
              element={
                <RequireFeature feature="whatsapp">
                  <WhatsAppPage />
                </RequireFeature>
              }
            />
            <Route path="/settings" element={<SettingsPage />} />
            <Route
              path="/audit-logs"
              element={
                <RequireFeature feature="auditLogs">
                  <AuditLogsPage />
                </RequireFeature>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
