import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { SuperAdminShell } from '@/components/layout/SuperAdminShell';
import { RequireFeature } from '@/routes/RequireFeature';
import { LoginPage } from '@/pages/auth/LoginPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { MembersPage } from '@/pages/MembersPage';
import { MemberDetailPage } from '@/pages/MemberDetailPage';
import { PlansPage } from '@/pages/PlansPage';
import { ExpiriesPage } from '@/pages/ExpiriesPage';
import { PaymentsPage } from '@/pages/PaymentsPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { WhatsAppPage } from '@/pages/WhatsAppPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { AuditLogsPage } from '@/pages/AuditLogsPage';
import { SuperAdminOverviewPage } from '@/pages/superAdmin/SuperAdminOverviewPage';
import { SuperAdminGymsPage } from '@/pages/superAdmin/SuperAdminGymsPage';
import { SuperAdminGymDetailPage } from '@/pages/superAdmin/SuperAdminGymDetailPage';
import { SuperAdminUsersPage } from '@/pages/superAdmin/SuperAdminUsersPage';

export function AppRouter() {
  return (
    <BrowserRouter>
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
    </BrowserRouter>
  );
}
