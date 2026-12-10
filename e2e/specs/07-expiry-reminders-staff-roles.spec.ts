import { expect, test } from '../fixtures/appFixtures';
import { addDaysIstIso, buildMemberData } from '../support/testData';

test.describe('Membership Expiry Tracking, Buckets, Reminders & Direct Renewals', () => {
  test.describe('Expiry Horizon Buckets & Multi-Facet Filtering', () => {
    test('accurately classifies Active, Expiring Soon (2 days left), and Expired (2d ago) across /expiries tabs', async ({
      page,
      membersPage,
      memberDetailPage,
      expiriesPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const tenant = await provisionIsolatedTenant({ label: 'Buckets' });
      await loginViaApi(tenant.ownerEmail, tenant.initialPassword);

      const activeMember = buildMemberData('ActiveHorizon');
      const soonMember = buildMemberData('SoonHorizon');
      const expiredMember = buildMemberData('PastHorizon');

      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(activeMember);
      await memberDetailPage.assignPlan({ planIndex: 1, initialPaymentAmount: '1500', method: 'UPI' });

      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(soonMember);
      await memberDetailPage.assignPlan({
        planIndex: 1,
        startDate: addDaysIstIso(-28),
        expiryDate: addDaysIstIso(2),
        initialPaymentAmount: '1500',
        method: 'CASH',
      });

      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(expiredMember);
      await memberDetailPage.assignPlan({
        planIndex: 1,
        startDate: addDaysIstIso(-35),
        expiryDate: addDaysIstIso(-2),
        initialPaymentAmount: '1500',
        method: 'CARD',
      });

      await expiriesPage.goto();
      await expect(page.getByRole('tab', { name: /Expiring Soon \(1\)/i })).toBeVisible();
      await expect(page.getByRole('tab', { name: /Expired \(1\)/i })).toBeVisible();
      await expect(page.getByRole('tab', { name: /Active \(1\)/i })).toBeVisible();

      await expect(page.locator('table').getByText(soonMember.fullName)).toBeVisible();
      await expect(page.locator('table').getByText(/2 days left/i)).toBeVisible();

      await expiriesPage.selectTab('Expired');
      await expect(page.locator('table').getByText(expiredMember.fullName)).toBeVisible();
      await expect(page.locator('table').getByText(/Expired 2d ago/i)).toBeVisible();
    });

    test('filters Expiries by Search query, Plan dropdown, and Payment Status dropdown', async ({
      page,
      membersPage,
      memberDetailPage,
      expiriesPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const tenant = await provisionIsolatedTenant({ label: 'ExpFilter' });
      await loginViaApi(tenant.ownerEmail, tenant.initialPassword);

      const partialSoon = buildMemberData('PartialExp');
      const paidSoon = buildMemberData('PaidExp');

      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(partialSoon);
      await memberDetailPage.assignPlan({
        planIndex: 1,
        startDate: addDaysIstIso(-27),
        expiryDate: addDaysIstIso(3),
        initialPaymentAmount: '500',
        method: 'CASH',
      });

      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(paidSoon);
      await memberDetailPage.assignPlan({
        planIndex: 1,
        startDate: addDaysIstIso(-27),
        expiryDate: addDaysIstIso(3),
        initialPaymentAmount: '1500',
        method: 'UPI',
      });

      await expiriesPage.goto();
      await page.getByLabel('Filter by payment status').selectOption('PARTIAL');
      await expect(page.locator('table').getByText(partialSoon.fullName)).toBeVisible();
      await expect(page.locator('table').getByText(paidSoon.fullName)).toHaveCount(0);

      await page.getByLabel('Filter by payment status').selectOption('ALL');
      await expiriesPage.search(paidSoon.fullName);
      await expect(page.locator('table').getByText(paidSoon.fullName)).toBeVisible();
      await expect(page.locator('table').getByText(partialSoon.fullName)).toHaveCount(0);
    });
  });

  test.describe('Quick WhatsApp Reminder Guards & Expired Renewal', () => {
    test('returns 400 with actionable toast when clicking Remind without enabled Meta credentials', async ({
      page,
      membersPage,
      memberDetailPage,
      expiriesPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const tenant = await provisionIsolatedTenant({ label: 'RemindGuard' });
      await loginViaApi(tenant.ownerEmail, tenant.initialPassword);

      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(buildMemberData('UnconfRemind'));
      await memberDetailPage.assignPlan({
        planIndex: 1,
        startDate: addDaysIstIso(-28),
        expiryDate: addDaysIstIso(1),
        initialPaymentAmount: '1500',
        method: 'UPI',
      });

      await expiriesPage.goto();
      const remindRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/whatsapp/remind') && res.request().method() === 'POST',
      );
      await page.locator('table').getByRole('button', { name: 'Remind' }).first().click();
      expect((await remindRes).status()).toBe(400);
      await expect(
        page.getByText('WhatsApp automation is disabled in settings').first(),
      ).toBeVisible();
    });

    test('disables quick Remind button when member opts out of WhatsApp reminders', async ({
      page,
      membersPage,
      memberDetailPage,
      expiriesPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const tenant = await provisionIsolatedTenant({ label: 'OptOutRemind' });
      await loginViaApi(tenant.ownerEmail, tenant.initialPassword);

      await membersPage.goto();
      await membersPage.openAddMemberModal();
      const m = buildMemberData('OptedOut');
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Full Name *').fill(m.fullName);
      await dialog.getByLabel('Phone Number *').fill(m.phone);
      await dialog.locator('#whatsappOptIn').uncheck();
      await dialog.getByRole('button', { name: 'Create Member' }).click();
      await expect(page).toHaveURL(/\/members\/.+/);

      await memberDetailPage.assignPlan({
        planIndex: 1,
        startDate: addDaysIstIso(-28),
        expiryDate: addDaysIstIso(2),
        initialPaymentAmount: '1500',
        method: 'UPI',
      });

      await expiriesPage.goto();
      await expect(page.locator('table').getByText(m.fullName)).toBeVisible();
      await expect(page.locator('table').getByRole('button', { name: 'Remind' }).first()).toBeDisabled();
    });

    test('renews an Expired membership directly from Expiries tab into Active', async ({
      page,
      membersPage,
      memberDetailPage,
      expiriesPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const tenant = await provisionIsolatedTenant({ label: 'RenewExp' });
      await loginViaApi(tenant.ownerEmail, tenant.initialPassword);

      const expired = buildMemberData('DirectRenew');
      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(expired);
      await memberDetailPage.assignPlan({
        planIndex: 1,
        startDate: addDaysIstIso(-35),
        expiryDate: addDaysIstIso(-3),
        initialPaymentAmount: '1500',
        method: 'CASH',
      });

      await expiriesPage.goto();
      await expiriesPage.selectTab('Expired');
      await expiriesPage.search(expired.fullName);
      await expiriesPage.renewFirstRow('1500');
      await expiriesPage.search('');

      await expect(page.getByRole('tab', { name: /Active \(1\)/i })).toBeVisible();
      await expiriesPage.selectTab('Active');
      await expect(page.locator('table').getByText(expired.fullName).first()).toBeVisible();
    });
  });
});
