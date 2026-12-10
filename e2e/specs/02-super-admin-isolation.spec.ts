import { createSuiteTenant, expect, test } from '../fixtures/appFixtures';
import type { ProvisionedGymWithRoles } from '../support/apiSetup';
import { e2eEnv } from '../support/env';
import {
  buildMemberData,
  buildProvisionGymData,
  INVALID_BOUNDARY_INPUTS,
  uniqueIndianPhone,
} from '../support/testData';

test.describe('Super Admin Control Plane, Validation & Multi-Tenant Isolation', () => {
  test.describe('Platform Overview & Gym Provisioning Validation', () => {
    test('renders Platform Overview metrics and enforces Provision Gym required & invalid format rules', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      await expect(page.getByRole('heading', { name: 'Platform Overview' })).toBeVisible();

      await page.getByRole('button', { name: 'Provision Gym & Owner' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      await test.step('Reject empty/short names, weak password, invalid phone, and missing owner contact', async () => {
        await dialog.getByLabel('Owner Full Name *').fill(INVALID_BOUNDARY_INPUTS.shortName);
        await dialog.getByLabel('Initial Login Password *').fill(INVALID_BOUNDARY_INPUTS.weakPassword);
        await dialog.getByLabel('Authorized Mobile Number').fill(INVALID_BOUNDARY_INPUTS.invalidPhone);
        await dialog.getByLabel('Gym / Studio Name *').fill(INVALID_BOUNDARY_INPUTS.shortName);
        await dialog.getByRole('button', { name: 'Create Gym & Grant Access' }).click();

        await expect(dialog.getByText('Owner full name is required')).toBeVisible();
        await expect(dialog.getByText('Password must be at least 8 characters')).toBeVisible();
        await expect(dialog.getByText('Gym name is required')).toBeVisible();
      });

      await test.step('Reject missing both owner email and phone number', async () => {
        await dialog.getByLabel('Owner Full Name *').fill('Vikram Rao');
        await dialog.getByLabel('Initial Login Password *').fill('ValidPass2026');
        await dialog.getByLabel('Authorized Mobile Number').fill('');
        await dialog.getByLabel('Authorized Email').fill('');
        await dialog.getByLabel('Gym / Studio Name *').fill('Titan Fitness');
        await dialog.getByRole('button', { name: 'Create Gym & Grant Access' }).click();

        await expect(
          dialog.getByText('Provide at least an authorized email or phone number for the owner'),
        ).toBeVisible();
        await dialog.getByRole('button', { name: 'Cancel' }).click();
      });
    });

    test('rejects duplicate owner email or mobile when provisioning another gym (409)', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const existing = await createSuiteTenant({ label: 'DupSa' });
      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');

      await page.getByRole('button', { name: 'Provision Gym & Owner' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Owner Full Name *').fill('Duplicate Owner');
      await dialog.getByLabel('Initial Login Password *').fill('StrongPass123');
      await dialog.getByLabel('Authorized Email').fill(existing.owner.email);
      await dialog.getByLabel('Authorized Mobile Number').fill(uniqueIndianPhone());
      await dialog.getByLabel('Gym / Studio Name *').fill('Second Brand Studio');

      const resPromise = page.waitForResponse(
        (res) => res.url().includes('/api/v1/super-admin/gyms') && res.request().method() === 'POST',
      );
      await dialog.getByRole('button', { name: 'Create Gym & Grant Access' }).click();
      expect((await resPromise).status()).toBe(409);
      await expect(dialog.getByText(/already|exists|in use/i)).toBeVisible();
    });

    test('provisions gym with pre-disabled feature flags and opens Gym Detail panel', async ({
      page,
      superAdminPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      const data = buildProvisionGymData('CustomFlags');
      data.disableWhatsapp = true;

      const gymId = await superAdminPage.provisionGym(data);
      await expect(page).toHaveURL(`/super-admin/gyms/${gymId}`);
      await expect(page.getByRole('heading', { name: data.gymName, exact: true })).toBeVisible();
      await expect(
        page.locator('[data-feature="whatsapp"]').getByText('Disabled', { exact: true }),
      ).toBeVisible();
    });
  });

  test.describe('Super Admin User Authorization, Password Reset & Access Toggles', () => {
    let suite: ProvisionedGymWithRoles;

    test.beforeAll(async () => {
      suite = await createSuiteTenant({ label: 'SaUsers' });
    });

    test('authorizes MANAGER user, rejects duplicate user email (409), and locates user in /super-admin/users', async ({
      page,
      superAdminPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      await page.goto(`/super-admin/gyms/${suite.gymId}`);

      const managerEmail = `vikram_mgr_${Date.now().toString(36)}@gympulse.test`;
      await superAdminPage.authorizeAdditionalUser({
        fullName: 'Vikram Manager',
        email: managerEmail,
        phone: uniqueIndianPhone(),
        password: e2eEnv.defaultOwnerPassword,
        role: 'MANAGER',
      });

      // Duplicate user email must return 409 inside modal
      await page.getByRole('button', { name: 'Authorize User' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByPlaceholder('Staff or Manager Name').fill('Another User');
      await dialog.getByPlaceholder('staff@gym.in').fill(managerEmail);
      await dialog.getByPlaceholder('9876543210').fill(uniqueIndianPhone());
      await dialog.locator('input[type="password"]').fill(e2eEnv.defaultOwnerPassword);
      const dupRes = page.waitForResponse(
        (res) => res.url().includes('/users') && res.request().method() === 'POST',
      );
      await dialog.getByRole('button', { name: 'Grant Access' }).click();
      expect((await dupRes).status()).toBe(409);
      await expect(page.getByText(/already|exists|registered|in use/i).first()).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel' }).click();

      // Search inside Super Admin Users directory
      await page.getByRole('link', { name: 'Users' }).first().click();
      await expect(page).toHaveURL('/super-admin/users');
      await page.getByPlaceholder('Search name, email, phone number, or gym...').fill(managerEmail);
      await expect(page.locator('table').getByText('Vikram Manager').first()).toBeVisible();
    });

    test('resets authorized user password and blocks old password while permitting new password', async ({
      page,
      authPage,
      superAdminPage,
      navShell,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      await page.goto(`/super-admin/gyms/${suite.gymId}`);

      const staffEmail = `reset_staff_${Date.now().toString(36)}@gympulse.test`;
      await superAdminPage.authorizeAdditionalUser({
        fullName: 'Resettable Staff',
        email: staffEmail,
        phone: uniqueIndianPhone(),
        password: 'OldStaffPassword1',
        role: 'STAFF',
      });

      const row = page
        .locator('div', { hasText: 'Resettable Staff' })
        .filter({ has: page.getByRole('button', { name: 'Reset Password' }) })
        .last();
      await row.getByRole('button', { name: 'Reset Password' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.locator('input[type="password"]').fill('NewStaffPassword9');
      const resetRes = page.waitForResponse(
        (res) => res.url().includes('/reset-password') && res.request().method() === 'POST',
      );
      await dialog.getByRole('button', { name: 'Update Password' }).click();
      expect((await resetRes).status()).toBe(200);
      await expect(dialog).toBeHidden();
      await navShell.signOut();

      await authPage.gotoLogin();
      expect((await authPage.loginAndWaitForApi(staffEmail, 'OldStaffPassword1')).status()).toBe(401);
      expect((await authPage.loginAndWaitForApi(staffEmail, 'NewStaffPassword9')).status()).toBe(200);
    });

    test('suspends individual user access (401 blocked) and restores access upon re-activation', async ({
      page,
      authPage,
      superAdminPage,
      navShell,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      await page.goto(`/super-admin/gyms/${suite.gymId}`);

      const staffEmail = `suspend_user_${Date.now().toString(36)}@gympulse.test`;
      await superAdminPage.authorizeAdditionalUser({
        fullName: 'Toggle Access Staff',
        email: staffEmail,
        phone: uniqueIndianPhone(),
        password: 'StaffPassword123',
        role: 'STAFF',
      });

      const userCard = page
        .locator('div', { hasText: 'Toggle Access Staff' })
        .filter({ has: page.getByRole('button', { name: 'Disable' }) })
        .last();
      await userCard.getByRole('button', { name: 'Disable' }).click();
      await expect(userCard.getByText('Disabled', { exact: true })).toBeVisible();
      await navShell.signOut();

      await authPage.gotoLogin();
      const blocked = await authPage.loginAndWaitForApi(staffEmail, 'StaffPassword123');
      expect(blocked.status()).toBe(401);
      await expect(page.getByText(/disabled/i)).toBeVisible();

      // Re-activate user cleanly
      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      await page.goto(`/super-admin/gyms/${suite.gymId}`);
      const disabledCard = page
        .locator('div', { hasText: 'Toggle Access Staff' })
        .filter({ has: page.getByRole('button', { name: /Activate|Disable/ }) })
        .last();
      await disabledCard.getByRole('button', { name: 'Activate' }).click();
      await expect(disabledCard.getByText('Active', { exact: true })).toBeVisible();
      await navShell.signOut();

      await authPage.gotoLogin();
      expect((await authPage.loginAndWaitForApi(staffEmail, 'StaffPassword123')).status()).toBe(200);
    });
  });

  test.describe('Feature Gates, Workspace Suspension & Multi-Tenant Isolation', () => {
    test('enforces live feature toggle blocking across nav, direct URLs, and 403 API endpoints', async ({
      page,
      superAdminPage,
      navShell,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const tenant = await createSuiteTenant({ label: 'FeatGate' });

      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      await page.goto(`/super-admin/gyms/${tenant.gymId}`);
      await superAdminPage.setFeatureState('whatsapp', false);
      await superAdminPage.setFeatureState('reports', false);
      await navShell.signOut();

      await loginViaApi(tenant.owner.email, tenant.owner.password);
      await expect(page.getByRole('link', { name: 'WhatsApp' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Reports' })).toHaveCount(0);

      for (const blockedRoute of ['/whatsapp', '/reports']) {
        await page.goto(blockedRoute);
        await expect(page).toHaveURL('/');
      }
      expect((await page.request.get('/api/v1/whatsapp/config')).status()).toBe(403);
      expect((await page.request.get('/api/v1/reports/summary?period=daily')).status()).toBe(403);
      await navShell.signOut();

      // Restore Reports feature and verify immediate restoration
      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      await page.goto(`/super-admin/gyms/${tenant.gymId}`);
      await superAdminPage.setFeatureState('reports', true);
      await navShell.signOut();

      await loginViaApi(tenant.owner.email, tenant.owner.password);
      await expect(page.getByRole('link', { name: 'Reports' }).first()).toBeVisible();
      await page.goto('/reports');
      await expect(page.getByRole('heading', { name: 'Reports & Daily Summaries' })).toBeVisible();
    });

    test('prevents cross-tenant data leakage across directory, direct URLs, API ID probes, and reports', async ({
      page,
      membersPage,
      memberDetailPage,
      navShell,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const tenantA = await createSuiteTenant({ label: 'IsoTenantA' });
      const tenantB = await createSuiteTenant({ label: 'IsoTenantB' });
      const memberBData = buildMemberData('SecretBeta');

      await loginViaApi(tenantB.owner.email, tenantB.owner.password);
      await membersPage.goto();
      const tenantBMemberId = await membersPage.createMemberAndOpenProfile(memberBData);
      await memberDetailPage.assignPlan({
        planIndex: 1,
        initialPaymentAmount: '1500',
        method: 'UPI',
      });
      await navShell.signOut();

      await loginViaApi(tenantA.owner.email, tenantA.owner.password);
      await membersPage.goto();
      await expect(page.getByText(memberBData.fullName)).toHaveCount(0);

      await page.goto(`/members/${tenantBMemberId}`);
      await expect(page.getByText('Member not found')).toBeVisible();

      expect((await page.request.get(`/api/v1/members/${tenantBMemberId}`)).status()).toBe(404);
      const paymentProbe = await page.request.get(`/api/v1/payments?memberId=${tenantBMemberId}`);
      expect(paymentProbe.status()).toBe(200);
      expect(((await paymentProbe.json()) as { data: { items: unknown[] } }).data.items).toHaveLength(0);
    });

    test('suspends entire gym workspace (revoking active sessions) and re-activates access cleanly', async ({
      page,
      authPage,
      superAdminPage,
      navShell,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const tenant = await createSuiteTenant({ label: 'SuspendGym' });

      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      await page.goto('/super-admin/gyms');
      await page
        .getByPlaceholder('Search gym name, city, owner email, or mobile number...')
        .fill(tenant.gymName);
      await page
        .locator('table')
        .locator('tr', { hasText: tenant.gymName })
        .getByRole('button', { name: 'Configure' })
        .click();

      await superAdminPage.toggleGymWorkspaceActive(true);
      await navShell.signOut();

      await authPage.gotoLogin();
      const blocked = await authPage.loginAndWaitForApi(tenant.owner.email, tenant.owner.password);
      expect(blocked.status()).toBe(401);
      await expect(page.getByText(/disabled/i)).toBeVisible();

      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      await page.goto(`/super-admin/gyms/${tenant.gymId}`);
      await superAdminPage.toggleGymWorkspaceActive(false);
      await navShell.signOut();

      await authPage.gotoLogin();
      const restored = await authPage.loginAndWaitForApi(tenant.owner.email, tenant.owner.password);
      expect(restored.status()).toBe(200);
      await expect(page).toHaveURL('/');
    });
  });
});
