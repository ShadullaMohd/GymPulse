import { expect, test } from '../fixtures/appFixtures';
import { buildMemberData, buildProvisionGymData, uniqueIndianPhone } from '../support/testData';
import { e2eEnv } from '../support/env';

test.describe('Super Admin Control Plane, Feature Toggles & Multi-Tenant Isolation', () => {
  test('enforces Super Admin gym provisioning, feature blocking, user authorization, and strict cross-tenant isolation', async ({
    page,
    authPage,
    navShell,
    superAdminPage,
    membersPage,
    provisionIsolatedTenant,
    loginAsSuperAdmin,
    loginAsOwner,
    pageErrors: _pageErrors,
  }) => {
    // Prepare confidential Gym B + Member B beforehand so cross-tenant isolation can be verified
    const gymB = await provisionIsolatedTenant({ label: 'TenantB' });
    const memberBData = buildMemberData('ConfidentialB');
    let gymBMemberId = '';

    await test.step('Create a confidential member inside Tenant B', async () => {
      await loginAsOwner(gymB);
      gymBMemberId = await membersPage.createMemberAndOpenProfile(memberBData);
      await navShell.signOut();
    });

    const gymAData = buildProvisionGymData('TenantA');
    const managerEmail = `mgr_${Date.now()}@gympulse.test`;
    const managerPhone = uniqueIndianPhone();

    await test.step('Super Admin provisions Tenant A via UI, toggles WhatsApp feature off, and authorizes a manager', async () => {
      await loginAsSuperAdmin();
      await superAdminPage.provisionGym(gymAData);

      await superAdminPage.setFeatureState('whatsapp', false);

      await superAdminPage.authorizeAdditionalUser({
        fullName: 'Vikram Manager',
        email: managerEmail,
        phone: managerPhone,
        password: e2eEnv.defaultOwnerPassword,
        role: 'MANAGER',
      });

      await page.getByRole('link', { name: 'Users' }).first().click();
      await expect(page).toHaveURL('/super-admin/users');
      await page.getByPlaceholder('Search name, email, phone number, or gym...').fill(managerEmail);
      await expect(page.locator('table').getByText('Vikram Manager').first()).toBeVisible();

      await navShell.signOut();
    });

    await test.step('Verify Tenant A owner cannot access disabled WhatsApp module or Tenant B data via UI or API', async () => {
      await loginAsOwner(
        {
          ...gymAData,
          gymId: 'unused-in-login',
          ownerUserId: 'unused-in-login',
        },
        false,
      );

      // Feature disabled check in UI & URL
      await expect(page.getByRole('link', { name: 'WhatsApp' })).toHaveCount(0);
      await page.goto('/whatsapp');
      await expect(page).toHaveURL('/');

      // Feature disabled check at API layer
      const waApiRes = await page.request.get('/api/v1/whatsapp/config');
      expect(waApiRes.status()).toBe(403);

      // Tenant isolation check in UI Directory + Direct URL + Direct API ID probe
      await membersPage.goto();
      await expect(page.getByText(memberBData.fullName)).toHaveCount(0);

      await page.goto(`/members/${gymBMemberId}`);
      await expect(page.getByText('Member not found')).toBeVisible();

      const crossTenantApi = await page.request.get(`/api/v1/members/${gymBMemberId}`);
      expect(crossTenantApi.status()).toBe(404);

      await navShell.signOut();
    });

    await test.step('Super Admin suspends Tenant A workspace and blocks subsequent logins', async () => {
      await loginAsSuperAdmin();
      await page.getByRole('link', { name: 'Gyms' }).first().click();
      await expect(page).toHaveURL('/super-admin/gyms');

      await page
        .getByPlaceholder('Search gym name, city, owner email, or mobile number...')
        .fill(gymAData.gymName);
      await page
        .locator('table')
        .locator('tr', { hasText: gymAData.gymName })
        .getByRole('button', { name: 'Configure' })
        .click();
      await expect(page).toHaveURL(/\/super-admin\/gyms\/.+/);

      await superAdminPage.toggleGymWorkspaceActive(true);
      await navShell.signOut();

      await authPage.gotoLogin();
      const blockedLogin = await authPage.loginAndWaitForApi(
        gymAData.ownerEmail,
        gymAData.initialPassword,
      );
      expect(blockedLogin.status()).toBe(401);
      await expect(page.getByText(/disabled/i)).toBeVisible();
    });
  });
});
