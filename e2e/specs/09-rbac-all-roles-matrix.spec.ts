import { createSuiteTenant, expect, test } from '../fixtures/appFixtures';
import type { ProvisionedGymWithRoles } from '../support/apiSetup';
import { e2eEnv } from '../support/env';
import { buildMemberData, SAMPLE_PNG_BUFFER } from '../support/testData';

test.describe('Role-Based Access Control (RBAC) Matrix & API Security Boundaries', () => {
  let suite: ProvisionedGymWithRoles;

  test.beforeAll(async () => {
    suite = await createSuiteTenant({
      label: 'RbacMatrix',
      includeManager: true,
      includeStaff: true,
    });
  });

  test.describe('OWNER Role Capabilities & Super Admin Guard', () => {
    test('OWNER can update Gym Profile, configure WhatsApp, and export full JSON backup', async ({
      page,
      settingsPage,
      whatsappPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const csrf = await loginViaApi(suite.owner.email, suite.owner.password);

      await settingsPage.goto();
      await settingsPage.updateGymDetails({ city: 'Hyderabad' });
      await expect(page.getByText('Gym profile & settings updated')).toBeVisible();

      const backup = await settingsPage.downloadFullBackup();
      expect(backup.suggestedFilename()).toMatch(/\.json$/i);

      await whatsappPage.goto();
      const saveWaRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/whatsapp/config') && res.request().method() === 'PUT',
      );
      await whatsappPage.saveSettings({ enableAutomation: false });
      expect((await saveWaRes).status()).toBe(200);
      expect(csrf.length).toBeGreaterThan(10);
    });

    test('OWNER is strictly blocked from /super-admin UI routes and /api/v1/super-admin/* (403)', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const csrf = await loginViaApi(suite.owner.email, suite.owner.password);

      for (const saRoute of ['/super-admin', '/super-admin/gyms', '/super-admin/users']) {
        await page.goto(saRoute);
        await expect(page).toHaveURL('/');
      }

      expect((await page.request.get('/api/v1/super-admin/overview')).status()).toBe(403);
      expect((await page.request.get('/api/v1/super-admin/gyms')).status()).toBe(403);
      const createRes = await page.request.post('/api/v1/super-admin/gyms', {
        headers: { 'X-CSRF-Token': csrf },
        data: {},
      });
      expect(createRes.status()).toBe(403);
    });
  });

  test.describe('MANAGER Role Capabilities & Owner-Only Backup Restriction', () => {
    test('MANAGER can execute Member CRUD, Payments & Operational Reports cleanly', async ({
      page,
      membersPage,
      memberDetailPage,
      reportsPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.manager!.email, suite.manager!.password);

      const m = buildMemberData('MgrOp');
      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(m);
      await memberDetailPage.assignPlan({
        planIndex: 1,
        initialPaymentAmount: '1500',
        method: 'UPI',
      });

      await reportsPage.goto();
      await expect(page.getByText(m.fullName).first()).toBeVisible();
    });

    test('MANAGER can update Gym Settings & WhatsApp config and run WhatsApp checks (200)', async ({
      page,
      settingsPage,
      whatsappPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const csrf = await loginViaApi(suite.manager!.email, suite.manager!.password);

      await settingsPage.goto();
      await settingsPage.updateGymDetails({ city: 'Chennai' });
      await expect(page.getByText('Gym profile & settings updated')).toBeVisible();

      await whatsappPage.goto();
      await whatsappPage.saveSettings({ enableAutomation: false });
      await expect(page.getByText('WhatsApp configuration saved securely')).toBeVisible();

      const jobRes = await page.request.post('/api/v1/whatsapp/jobs/run', {
        headers: { 'X-CSRF-Token': csrf },
      });
      expect(jobRes.status()).toBe(200);
    });

    test('MANAGER is strictly blocked (403 FORBIDDEN) from OWNER-only Full Gym Backup export in UI & API', async ({
      page,
      settingsPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.manager!.email, suite.manager!.password);

      const exportRes = await page.request.get('/api/v1/gyms/current/export');
      expect(exportRes.status()).toBe(403);
      const errBody = (await exportRes.json()) as { error: { message: string } };
      expect(errBody.error.message).toBe('Insufficient permissions for this action');

      await settingsPage.goto();
      await settingsPage.openTab('Subscription & Export');
      const uiExportRes = page.waitForResponse((res) => res.url().includes('/gyms/current/export'));
      await page.getByRole('button', { name: 'Download Gym Backup (JSON)' }).click();
      expect((await uiExportRes).status()).toBe(403);
      await expect(page.getByText('Failed to download file').first()).toBeVisible();
    });

    test('MANAGER is strictly blocked from Super Admin control plane routes and endpoints (403)', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.manager!.email, suite.manager!.password);
      await page.goto('/super-admin');
      await expect(page).toHaveURL('/');
      expect((await page.request.get('/api/v1/super-admin/overview')).status()).toBe(403);
    });
  });

  test.describe('STAFF Role Operational Permissions & Admin Route Restrictions', () => {
    test('STAFF can perform Member/Payment front-desk operations and update personal profile settings', async ({
      page,
      membersPage,
      memberDetailPage,
      settingsPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.staff!.email, suite.staff!.password);

      const m = buildMemberData('StaffDesk');
      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(m);
      await memberDetailPage.assignPlan({
        planIndex: 1,
        initialPaymentAmount: '500',
        method: 'CASH',
      });
      await expect(page.getByText('Partial').first()).toBeVisible();

      await settingsPage.goto();
      await settingsPage.openTab('User & Security');
      const saveProfileRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/settings/profile') && res.request().method() === 'PUT',
      );
      await page.getByRole('button', { name: 'Update Profile' }).click();
      expect((await saveProfileRes).status()).toBe(200);
    });

    test('STAFF is strictly blocked (403) from updating Gym Profile or uploading Gym Logo', async ({
      page,
      settingsPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const csrf = await loginViaApi(suite.staff!.email, suite.staff!.password);

      const putGym = await page.request.put('/api/v1/gyms/current', {
        headers: { 'X-CSRF-Token': csrf },
        data: {
          name: 'Unauthorized Rename',
          timezone: 'Asia/Kolkata',
          currency: 'INR',
          expiryThresholdDays: 7,
        },
      });
      expect(putGym.status()).toBe(403);

      const postLogo = await page.request.post('/api/v1/gyms/current/logo', {
        headers: { 'X-CSRF-Token': csrf },
        multipart: {
          logo: { name: 'hack.png', mimeType: 'image/png', buffer: SAMPLE_PNG_BUFFER },
        },
      });
      expect(postLogo.status()).toBe(403);

      await settingsPage.goto();
      const saveGymRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/gyms/current') && res.request().method() === 'PUT',
      );
      await page.getByRole('button', { name: 'Save Gym Settings' }).click();
      expect((await saveGymRes).status()).toBe(403);
      await expect(page.getByText('Insufficient permissions for this action').first()).toBeVisible();
    });

    test('STAFF is strictly blocked (403) from WhatsApp config/jobs writes and Full Gym JSON Backup', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const csrf = await loginViaApi(suite.staff!.email, suite.staff!.password);

      const putWa = await page.request.put('/api/v1/whatsapp/config', {
        headers: { 'X-CSRF-Token': csrf },
        data: {
          isEnabled: false,
          apiVersion: 'v21.0',
          reminderTemplateName: 'expiry_alert',
          reminderTemplateLanguage: 'en',
          dailyReportTemplateName: 'daily_summary',
          reminderDaysBefore: [2],
          reminderSendHour: 10,
          ownerReportEnabled: false,
          ownerReportHour: 20,
        },
      });
      expect(putWa.status()).toBe(403);

      const runJobs = await page.request.post('/api/v1/whatsapp/jobs/run', {
        headers: { 'X-CSRF-Token': csrf },
      });
      expect(runJobs.status()).toBe(403);

      const backup = await page.request.get('/api/v1/gyms/current/export');
      expect(backup.status()).toBe(403);
    });

    test('STAFF is blocked from Super Admin routes and disabling Staff leaves Owner & Manager active', async ({
      page,
      authPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const isolation = await createSuiteTenant({
        label: 'StaffSuspend',
        includeManager: true,
        includeStaff: true,
      });

      // Verify STAFF cannot visit /super-admin
      await loginViaApi(isolation.staff!.email, isolation.staff!.password);
      await page.goto('/super-admin');
      await expect(page).toHaveURL('/');
      expect((await page.request.get('/api/v1/super-admin/overview')).status()).toBe(403);

      // Super Admin suspends Staff only
      const saCsrf = await loginViaApi(
        e2eEnv.superAdmin.email,
        e2eEnv.superAdmin.password,
        '/super-admin',
      );
      const disableRes = await page.request.patch(
        `/api/v1/super-admin/users/${isolation.staff!.userId}/status`,
        {
          headers: { 'X-CSRF-Token': saCsrf },
          data: { isActive: false },
        },
      );
      expect(disableRes.status()).toBe(200);
      await page.context().clearCookies();

      await authPage.gotoLogin();
      expect(
        (await authPage.loginAndWaitForApi(isolation.staff!.email, isolation.staff!.password)).status(),
      ).toBe(401);
      expect(
        (await authPage.loginAndWaitForApi(isolation.manager!.email, isolation.manager!.password)).status(),
      ).toBe(200);
    });
  });

  test.describe('SUPER_ADMIN Isolation, CSRF Validation & Malformed API Guards', () => {
    test('SUPER_ADMIN is isolated from tenant routes (/members, /payments -> /super-admin & API 403)', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');

      for (const tenantRoute of ['/members', '/payments', '/plans', '/']) {
        await page.goto(tenantRoute);
        await expect(page).toHaveURL('/super-admin');
      }

      expect((await page.request.get('/api/v1/members')).status()).toBe(403);
      expect((await page.request.get('/api/v1/dashboard')).status()).toBe(403);
      expect((await page.request.get('/api/v1/payments')).status()).toBe(403);
    });

    test('blocks mutating requests with missing or mismatched X-CSRF-Token cleanly (403)', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);

      const noCsrf = await page.request.post('/api/v1/members', {
        data: { fullName: 'CSRF Test', phone: '9876501234', joiningDate: '2026-04-01' },
      });
      expect(noCsrf.status()).toBe(403);

      const badCsrf = await page.request.put('/api/v1/gyms/current', {
        headers: { 'X-CSRF-Token': 'tampered-invalid-csrf-token' },
        data: { name: 'Tampered' },
      });
      expect(badCsrf.status()).toBe(403);

      await loginViaApi(e2eEnv.superAdmin.email, e2eEnv.superAdmin.password, '/super-admin');
      const saNoCsrf = await page.request.post('/api/v1/super-admin/gyms', { data: {} });
      expect(saNoCsrf.status()).toBe(403);
    });

    test('rejects malformed UUID path parameters with clean 400 validation errors across endpoints', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const csrf = await loginViaApi(suite.owner.email, suite.owner.password);

      for (const badEndpoint of [
        '/api/v1/members/not-a-valid-uuid',
        '/api/v1/payments/12345/receipt',
      ]) {
        const res = await page.request.get(badEndpoint);
        expect(res.status()).toBe(400);
        expect(await res.text()).not.toMatch(/PrismaClient|node_modules|at Object\./i);
      }

      const delPlan = await page.request.delete('/api/v1/plans/invalid-id', {
        headers: { 'X-CSRF-Token': csrf },
      });
      expect(delPlan.status()).toBe(400);

      const renewBad = await page.request.post('/api/v1/memberships/invalid-id/renew', {
        headers: { 'X-CSRF-Token': csrf },
        data: {},
      });
      expect(renewBad.status()).toBe(400);
    });
  });

  test.describe('All-Role Normalized Identifier Login Matrix', () => {
    test('authenticates OWNER, MANAGER, STAFF, and SUPER_ADMIN via phone, 0-prefixed phone, and mixed-case email', async ({
      page,
      authPage,
      navShell,
      pageErrors: _pageErrors,
    }) => {
      const attempts: Array<{ label: string; identifier: string; password: string; expectedUrl: string }> = [
        {
          label: 'OWNER uppercase email',
          identifier: suite.owner.email.toUpperCase(),
          password: suite.owner.password,
          expectedUrl: '/',
        },
        {
          label: 'MANAGER 10-digit mobile',
          identifier: suite.manager!.phone,
          password: suite.manager!.password,
          expectedUrl: '/',
        },
        {
          label: 'STAFF 0-prefixed mobile',
          identifier: `0${suite.staff!.phone}`,
          password: suite.staff!.password,
          expectedUrl: '/',
        },
        {
          label: 'SUPER_ADMIN email',
          identifier: e2eEnv.superAdmin.email,
          password: e2eEnv.superAdmin.password,
          expectedUrl: '/super-admin',
        },
      ];

      for (const attempt of attempts) {
        await test.step(`Sign in as ${attempt.label}`, async () => {
          await authPage.gotoLogin();
          const res = await authPage.loginAndWaitForApi(attempt.identifier, attempt.password);
          expect(res.status()).toBe(200);
          await expect(page).toHaveURL(attempt.expectedUrl);
          await navShell.signOut();
        });
      }
    });
  });
});
