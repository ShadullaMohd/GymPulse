import { test as base, expect, type Page } from '@playwright/test';
import { AuthPage } from '../pages/AuthPage';
import { DashboardPage } from '../pages/DashboardPage';
import { ExpiriesPage } from '../pages/ExpiriesPage';
import { MemberDetailPage } from '../pages/MemberDetailPage';
import { MembersPage } from '../pages/MembersPage';
import { NavigationShell } from '../pages/NavigationShell';
import { PaymentsPage } from '../pages/PaymentsPage';
import { PlansPage } from '../pages/PlansPage';
import { ReportsPage } from '../pages/ReportsPage';
import { SettingsPage } from '../pages/SettingsPage';
import { SuperAdminPage } from '../pages/SuperAdminPage';
import { WhatsAppPage } from '../pages/WhatsAppPage';
import { loginPageViaApi, provisionGymWithRolesApi, createSuiteTenant } from '../support/apiSetup';
import { e2eEnv } from '../support/env';
import { buildProvisionGymData, type ProvisionGymData } from '../support/testData';

export interface ProvisionedTenant extends ProvisionGymData {
  gymId: string;
  ownerUserId: string;
}

export interface AppFixtures {
  authPage: AuthPage;
  navShell: NavigationShell;
  superAdminPage: SuperAdminPage;
  dashboardPage: DashboardPage;
  membersPage: MembersPage;
  memberDetailPage: MemberDetailPage;
  plansPage: PlansPage;
  paymentsPage: PaymentsPage;
  expiriesPage: ExpiriesPage;
  reportsPage: ReportsPage;
  whatsappPage: WhatsAppPage;
  settingsPage: SettingsPage;
  pageErrors: string[];
  provisionIsolatedTenant: (
    overrides?: Partial<ProvisionGymData> & { label?: string },
  ) => Promise<ProvisionedTenant>;
  loginAsOwner: (tenant: ProvisionedTenant, usePhone?: boolean) => Promise<void>;
  loginAsSuperAdmin: () => Promise<void>;
  loginViaApi: (identifier: string, password: string, landing?: '/' | '/super-admin') => Promise<string>;
}

async function apiProvisionTenant(
  page: Page,
  overrides: Partial<ProvisionGymData> & { label?: string } = {},
): Promise<ProvisionedTenant> {
  const ctx = page.context().request;
  const saLogin = await ctx.post(`${e2eEnv.apiBaseUrl}/auth/login`, {
    data: {
      identifier: e2eEnv.superAdmin.email,
      password: e2eEnv.superAdmin.password,
    },
  });
  expect(saLogin.status()).toBe(200);
  const saJson = (await saLogin.json()) as { data: { csrfToken: string } };
  const csrfToken = saJson.data.csrfToken;

  const data = {
    ...buildProvisionGymData(overrides.label ?? 'Tenant'),
    ...overrides,
  };

  const createRes = await ctx.post(`${e2eEnv.apiBaseUrl}/super-admin/gyms`, {
    headers: { 'X-CSRF-Token': csrfToken },
    data: {
      ownerFullName: data.ownerFullName,
      ownerEmail: data.ownerEmail,
      ownerPhone: data.ownerPhone,
      initialPassword: data.initialPassword,
      gymName: data.gymName,
      city: data.city,
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      expiryThresholdDays: 7,
      subscriptionTier: 'PRO',
      subscriptionStatus: 'ACTIVE',
      enabledFeatures: {
        members: true,
        expiries: true,
        plans: true,
        payments: true,
        reports: true,
        whatsapp: data.disableWhatsapp ? false : true,
        auditLogs: true,
        dataExport: true,
      },
    },
  });
  expect(createRes.status()).toBe(201);
  const body = (await createRes.json()) as {
    data: { gym: { id: string }; owner: { id: string } };
  };

  // Clear Super Admin cookies from this browser context before any test UI navigation
  await ctx.post(`${e2eEnv.apiBaseUrl}/auth/logout`, {
    headers: { 'X-CSRF-Token': csrfToken },
  });
  await page.context().clearCookies();

  return {
    ...data,
    gymId: body.data.gym.id,
    ownerUserId: body.data.owner.id,
  };
}

export const test = base.extend<AppFixtures>({
  pageErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await use(errors);
    expect(errors, `Uncaught runtime page errors detected: ${errors.join(' | ')}`).toEqual([]);
  },
  authPage: async ({ page }, use) => {
    await use(new AuthPage(page));
  },
  navShell: async ({ page }, use) => {
    await use(new NavigationShell(page));
  },
  superAdminPage: async ({ page }, use) => {
    await use(new SuperAdminPage(page));
  },
  dashboardPage: async ({ page }, use) => {
    await use(new DashboardPage(page));
  },
  membersPage: async ({ page }, use) => {
    await use(new MembersPage(page));
  },
  memberDetailPage: async ({ page }, use) => {
    await use(new MemberDetailPage(page));
  },
  plansPage: async ({ page }, use) => {
    await use(new PlansPage(page));
  },
  paymentsPage: async ({ page }, use) => {
    await use(new PaymentsPage(page));
  },
  expiriesPage: async ({ page }, use) => {
    await use(new ExpiriesPage(page));
  },
  reportsPage: async ({ page }, use) => {
    await use(new ReportsPage(page));
  },
  whatsappPage: async ({ page }, use) => {
    await use(new WhatsAppPage(page));
  },
  settingsPage: async ({ page }, use) => {
    await use(new SettingsPage(page));
  },
  provisionIsolatedTenant: async ({ page }, use) => {
    await use((overrides) => apiProvisionTenant(page, overrides));
  },
  loginAsOwner: async ({ page }, use) => {
    await use(async (tenant, usePhone = false) => {
      const auth = new AuthPage(page);
      await auth.gotoLogin();
      const loginRes = await auth.loginAndWaitForApi(
        usePhone ? tenant.ownerPhone : tenant.ownerEmail,
        tenant.initialPassword,
      );
      expect(loginRes.status()).toBe(200);
      await expect(page).toHaveURL('/');
      await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    });
  },
  loginAsSuperAdmin: async ({ page }, use) => {
    await use(async () => {
      const auth = new AuthPage(page);
      await auth.gotoLogin();
      const loginRes = await auth.loginAndWaitForApi(
        e2eEnv.superAdmin.email,
        e2eEnv.superAdmin.password,
      );
      expect(loginRes.status()).toBe(200);
      await expect(page).toHaveURL('/super-admin');
      await expect(page.getByRole('heading', { name: 'Platform Overview' })).toBeVisible();
    });
  },
  loginViaApi: async ({ page }, use) => {
    await use((identifier, password, landing = '/') =>
      loginPageViaApi(page, identifier, password, landing),
    );
  },
});

export { createSuiteTenant, provisionGymWithRolesApi };

export { expect };
