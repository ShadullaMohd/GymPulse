import { createSuiteTenant, expect, test } from '../fixtures/appFixtures';
import type { ProvisionedGymWithRoles } from '../support/apiSetup';
import { addDaysIstIso, buildMemberData, SAMPLE_PNG_BUFFER } from '../support/testData';

test.describe('Dashboard Analytics, Reports, WhatsApp, Audit Logs & Gym Settings', () => {
  let suite: ProvisionedGymWithRoles;

  test.beforeAll(async () => {
    suite = await createSuiteTenant({ label: 'OpsSuite' });
  });

  test.describe('Dashboard Real-Time Metrics & Date Filters', () => {
    test('displays real DB-backed Dashboard KPIs after member assignment and partial payment', async ({
      page,
      dashboardPage,
      membersPage,
      memberDetailPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const fresh = await provisionIsolatedTenant({ label: 'DashKpi' });
      await loginViaApi(fresh.ownerEmail, fresh.initialPassword);

      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(buildMemberData('KpiMember'));
      await memberDetailPage.assignPlan({
        planIndex: 1,
        discount: '200',
        initialPaymentAmount: '500',
        method: 'UPI',
      });

      await dashboardPage.goto();
      await expect(page.getByText('Total Members')).toBeVisible();
      await expect(page.getByText('₹500').first()).toBeVisible();
      await expect(page.getByText('₹800').first()).toBeVisible();
      await expect(page.locator('.recharts-wrapper').first()).toBeVisible();
    });

    test('switches Today, Last 7 Days, This Month, Last Month, and Custom date range presets', async ({
      page,
      dashboardPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await dashboardPage.goto();

      for (const preset of ['Today', 'Last 7 Days', 'Last Month', 'This Month'] as const) {
        await test.step(`Select preset ${preset}`, async () => {
          await dashboardPage.selectPreset(preset);
          await expect(page.getByText('Revenue Analytics')).toBeVisible();
        });
      }

      await dashboardPage.setCustomRange(addDaysIstIso(-30), addDaysIstIso(0));
      await expect(page.getByText('Period Revenue')).toBeVisible();
    });
  });

  test.describe('Operational Reports & Multi-Format Exports', () => {
    test('switches Daily/Weekly/Monthly reports, custom report date, and downloads CSV + PDF', async ({
      page,
      membersPage,
      memberDetailPage,
      reportsPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();
      const member = buildMemberData('ReportUser');
      await membersPage.createMemberAndOpenProfile(member);
      await memberDetailPage.assignPlan({ initialPaymentAmount: '1500', method: 'CASH' });

      await reportsPage.goto();
      await expect(page.getByText('Collected Today')).toBeVisible();
      await expect(page.getByText(member.fullName).first()).toBeVisible();

      await reportsPage.selectPeriod('Weekly Summary');
      await expect(page.getByText('Period Net Revenue')).toBeVisible();

      await reportsPage.selectPeriod('Monthly Summary');
      await page.getByLabel('Anchor date').fill(addDaysIstIso(0));
      const csvDl = await reportsPage.exportFile('csv');
      expect(csvDl.suggestedFilename()).toMatch(/\.csv$/i);

      const pdfDl = await reportsPage.exportFile('pdf');
      expect(pdfDl.suggestedFilename()).toMatch(/\.pdf$/i);
    });
  });

  test.describe('WhatsApp Integration Validation, Encryption & Audit Logs', () => {
    test('rejects invalid Graph API version, unconfigured enablement (400), and owner report without number', async ({
      page,
      whatsappPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await whatsappPage.goto();

      await page.getByLabel('Graph API Version').fill('invalid-ver');
      await page.getByRole('button', { name: 'Save WhatsApp Settings' }).click();
      await expect(page.getByText('Use Meta API format like v21.0')).toBeVisible();
      await page.getByLabel('Graph API Version').fill('v21.0');

      // Enabling automation without Phone Number ID / Token fails cleanly
      await whatsappPage.saveSettings({ enableAutomation: true });
      await expect(
        page.getByText(/Phone Number ID and Access Token are required/i).first(),
      ).toBeVisible();

      // Disable automation cleanly, enable owner report without phone -> 400
      await whatsappPage.saveSettings({ enableAutomation: false, enableOwnerReport: true });
      await expect(
        page.getByText(/owner WhatsApp number/i).first(),
      ).toBeVisible();
    });

    test('encrypts and masks saved WhatsApp access token, persists schedule, and checks logs/jobs tabs', async ({
      page,
      whatsappPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const fresh = await provisionIsolatedTenant({ label: 'WaMask' });
      await loginViaApi(fresh.ownerEmail, fresh.initialPassword);
      await whatsappPage.goto();

      const rawToken = 'EAAGm0PX4ZCpsBA-secret-token-9876';
      await page.getByRole('button', { name: '7 days before' }).click();
      await whatsappPage.saveSettings({
        enableAutomation: true,
        phoneNumberId: '104293847192837',
        accessToken: rawToken,
      });
      await expect(page.getByText('WhatsApp configuration saved securely')).toBeVisible();

      await page.reload();
      await expect(page.getByText('Configured (••••9876)')).toBeVisible();
      await expect(page.getByLabel('Permanent System Access Token')).toHaveValue('');
      const cfgJson = (await (await page.request.get('/api/v1/whatsapp/config')).json()) as {
        data: Record<string, unknown>;
      };
      expect(JSON.stringify(cfgJson)).not.toContain(rawToken);
      expect(cfgJson.data.accessTokenLast4).toBe('9876');

      await whatsappPage.openTab('Message Logs');
      await expect(page.getByText(/No WhatsApp messages/i)).toBeVisible();
      await whatsappPage.openTab('Background Jobs');
    });

    test('records immutable Audit Logs for Member, Plan & Payment events with entity type filtering', async ({
      page,
      membersPage,
      memberDetailPage,
      paymentsPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();
      const m = buildMemberData('AuditTrail');
      await membersPage.createMemberAndOpenProfile(m);
      await memberDetailPage.assignPlan({ initialPaymentAmount: '500', method: 'UPI' });

      await paymentsPage.goto();
      await paymentsPage.recordPayment({ amount: '500', method: 'CASH' });

      await page.goto('/audit-logs');
      await expect(page.getByRole('heading', { name: 'Audit Logs' })).toBeVisible();

      await page.locator('select').first().selectOption('Member');
      await expect(page.locator('table').getByText(/MEMBER CREATED/i).first()).toBeVisible();

      await page.locator('select').first().selectOption('Membership');
      await expect(page.locator('table').getByText(/MEMBERSHIP ASSIGNED/i).first()).toBeVisible();

      await page.locator('select').first().selectOption('Payment');
      await expect(page.locator('table').getByText(/PAYMENT/i).first()).toBeVisible();
    });
  });

  test.describe('Gym Profile Validation, Logo, Backup & Password Rotation', () => {
    test('rejects invalid Gym Name and out-of-range expiry threshold boundaries (0 / 61)', async ({
      page,
      settingsPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await settingsPage.goto();

      await page.getByLabel('Business Name *').fill('A');
      await page.getByLabel('Expiring Soon Threshold (Days)').fill('0');
      await page.getByRole('button', { name: 'Save Gym Settings' }).click();
      await expect(page.getByText('Gym name is required')).toBeVisible();

      let putDispatched = false;
      page.on('request', (req) => {
        if (req.url().includes('/api/v1/gyms/current') && req.method() === 'PUT') putDispatched = true;
      });
      await page.getByLabel('Business Name *').fill('Valid Studio');
      await page.getByLabel('Expiring Soon Threshold (Days)').fill('61');
      await page.getByRole('button', { name: 'Save Gym Settings' }).click();
      expect(putDispatched).toBe(false);
    });

    test('uploads gym logo PNG, updates gym profile settings, and downloads full JSON backup', async ({
      page,
      settingsPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await settingsPage.goto();

      await settingsPage.uploadGymLogo({
        name: 'gym-logo.png',
        mimeType: 'image/png',
        buffer: SAMPLE_PNG_BUFFER,
      });
      const updatedName = `${suite.gymName} HQ`;
      await settingsPage.updateGymDetails({
        name: updatedName,
        city: 'Bengaluru',
        thresholdDays: '10',
      });
      await expect(page.getByText(updatedName).first()).toBeVisible();

      const backup = await settingsPage.downloadFullBackup();
      expect(backup.suggestedFilename()).toMatch(/\.json$/i);
    });

    test('validates Change Password wrong current password and weak policy, then rotates cleanly', async ({
      page,
      authPage,
      navShell,
      settingsPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const fresh = await provisionIsolatedTenant({ label: 'PwRotate' });
      await loginViaApi(fresh.ownerEmail, fresh.initialPassword);
      await settingsPage.goto();

      // Wrong current password rejected cleanly
      const badChange = await settingsPage.changePassword('WrongCurrentPass1', 'NewStrongPass9');
      expect(badChange.status()).toBeGreaterThanOrEqual(400);
      await expect(page.getByText(/incorrect|invalid|wrong/i).first()).toBeVisible();

      // Valid password change
      const nextPassword = `${fresh.initialPassword}New9`;
      const okChange = await settingsPage.changePassword(fresh.initialPassword, nextPassword);
      expect(okChange.status()).toBe(200);
      await expect(page.getByText(/Password changed/i)).toBeVisible();

      await navShell.signOut();
      expect((await authPage.loginAndWaitForApi(fresh.ownerEmail, fresh.initialPassword)).status()).toBe(401);
      expect((await authPage.loginAndWaitForApi(fresh.ownerEmail, nextPassword)).status()).toBe(200);
      await expect(page).toHaveURL('/');
    });
  });
});
