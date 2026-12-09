import { expect, test } from '../fixtures/appFixtures';
import { buildMemberData, SAMPLE_PNG_BUFFER } from '../support/testData';
import { e2eEnv } from '../support/env';

test.describe('Dashboard Analytics, Reports, WhatsApp Automation, Audit Logs & Settings', () => {
  test('verifies dashboard KPIs, date presets, Recharts charts, report exports, WhatsApp settings, audit logs, and password rotation', async ({
    page,
    authPage,
    navShell,
    dashboardPage,
    membersPage,
    memberDetailPage,
    reportsPage,
    whatsappPage,
    settingsPage,
    provisionIsolatedTenant,
    loginAsOwner,
    pageErrors: _pageErrors,
  }) => {
    const tenant = await provisionIsolatedTenant({ label: 'OpsSuite' });
    await loginAsOwner(tenant);

    const memberData = buildMemberData('Meera');

    await test.step('Create paid member & verify real Dashboard KPIs, date presets, and Recharts rendering', async () => {
      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(memberData);
      await memberDetailPage.assignPlan({
        initialPaymentAmount: '1500',
        method: 'UPI',
      });

      await dashboardPage.goto();
      await expect(page.getByText('Total Members')).toBeVisible();
      await expect(page.getByText('₹1,500').first()).toBeVisible();
      await expect(page.locator('.recharts-wrapper').first()).toBeVisible();

      await dashboardPage.selectPreset('Today');
      await expect(page.getByText('Period Revenue')).toBeVisible();

      await dashboardPage.selectPreset('Last 7 Days');
      await expect(page.getByText('₹1,500').first()).toBeVisible();

      await dashboardPage.setCustomRange('2026-01-01', '2026-12-31');
      await expect(page.getByText('Revenue Analytics')).toBeVisible();
    });

    await test.step('Switch Report periods and export both CSV and PDF reports', async () => {
      await reportsPage.goto();
      await expect(page.getByText('Collected Today')).toBeVisible();
      await expect(page.getByText(memberData.fullName).first()).toBeVisible();

      await reportsPage.selectPeriod('Weekly Summary');
      await expect(page.getByText('Period Net Revenue')).toBeVisible();

      await reportsPage.selectPeriod('Monthly Summary');
      const csvDl = await reportsPage.exportFile('csv');
      expect(csvDl.suggestedFilename()).toMatch(/\.csv$/i);

      const pdfDl = await reportsPage.exportFile('pdf');
      expect(pdfDl.suggestedFilename()).toMatch(/\.pdf$/i);
    });

    await test.step('Validate WhatsApp configuration constraints, save schedule settings, and check logs tabs', async () => {
      await whatsappPage.goto();

      // Enabling without credentials triggers validation error from server
      await whatsappPage.saveSettings({ enableAutomation: true });
      await expect(
        page.getByText(/Phone Number ID and Access Token are required/i).first(),
      ).toBeVisible();

      // Uncheck enableAutomation, toggle reminder day offsets, and save valid settings
      await page.getByRole('button', { name: '7 days before' }).click();
      await whatsappPage.saveSettings({ enableAutomation: false });
      await expect(page.getByText('WhatsApp configuration saved securely')).toBeVisible();

      await page.reload();
      await expect(page.getByRole('button', { name: '7 days before' })).toBeVisible();

      await whatsappPage.openTab('Message Logs');
      await expect(page.getByText(/No WhatsApp messages/i)).toBeVisible();
      await whatsappPage.openTab('Background Jobs');
    });

    await test.step('Verify immutable Audit Logs trail filters by entity type and search', async () => {
      await page.goto('/audit-logs');
      await expect(page.getByRole('heading', { name: 'Audit Logs' })).toBeVisible();

      await page.locator('select').first().selectOption('Member');
      await expect(page.locator('table').getByText(/MEMBER CREATED/i).first()).toBeVisible();
    });

    await test.step('Upload gym logo, update gym settings, export JSON backup, and change password with login verification', async () => {
      await settingsPage.goto();
      await settingsPage.uploadGymLogo({
        name: 'gym-logo.png',
        mimeType: 'image/png',
        buffer: SAMPLE_PNG_BUFFER,
      });
      await settingsPage.updateGymDetails({
        name: `${tenant.gymName} HQ`,
        city: 'Bengaluru',
        thresholdDays: '10',
      });
      await expect(page.getByText(`${tenant.gymName} HQ`).first()).toBeVisible();

      const jsonBackup = await settingsPage.downloadFullBackup();
      expect(jsonBackup.suggestedFilename()).toMatch(/\.json$/i);

      const nextPassword = `${e2eEnv.defaultOwnerPassword}New9`;
      const changeRes = await settingsPage.changePassword(tenant.initialPassword, nextPassword);
      expect(changeRes.status()).toBe(200);
      await expect(page.getByText(/Password changed/i)).toBeVisible();

      await navShell.signOut();

      // Verify old password fails (401) and new password logs in cleanly (200)
      const oldLogin = await authPage.loginAndWaitForApi(tenant.ownerEmail, tenant.initialPassword);
      expect(oldLogin.status()).toBe(401);

      const newLogin = await authPage.loginAndWaitForApi(tenant.ownerEmail, nextPassword);
      expect(newLogin.status()).toBe(200);
      await expect(page).toHaveURL('/');
    });
  });
});
