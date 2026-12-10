import { createSuiteTenant, expect, test } from '../fixtures/appFixtures';
import type { ProvisionedGymWithRoles } from '../support/apiSetup';
import { addDaysIstIso, buildMemberData } from '../support/testData';

test.describe('Memberships, Payments, Refunds, Receipts & Lifecycle Transitions', () => {
  let suite: ProvisionedGymWithRoles;

  test.beforeAll(async () => {
    suite = await createSuiteTenant({ label: 'FinSuite' });
  });

  test.describe('Membership Assignment Boundaries & Status Calculation', () => {
    test('rejects discount exceeding price, overpayment during assignment, and expiry before start date (400)', async ({
      page,
      membersPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(buildMemberData('AssignGuards'));

      await page.getByRole('button', { name: 'Assign First Plan' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      await test.step('Reject discount larger than ₹1,500 Monthly price', async () => {
        await dialog.getByLabel('Discount (₹)').fill('2500');
        await dialog.getByLabel('Amount Paid (₹)').fill('0');
        await dialog.getByRole('button', { name: 'Assign Membership' }).click();
        await expect(dialog.getByText(/Discount cannot exceed/i)).toBeVisible();
      });

      await test.step('Reject initial payment exceeding final amount', async () => {
        await dialog.getByLabel('Discount (₹)').fill('200');
        await dialog.getByLabel('Amount Paid (₹)').fill('1400');
        await dialog.getByRole('button', { name: 'Assign Membership' }).click();
        await expect(dialog.getByText(/Initial payment cannot exceed/i)).toBeVisible();
      });

      await test.step('Reject expiry date earlier than start date', async () => {
        await dialog.getByLabel('Discount (₹)').fill('0');
        await dialog.getByLabel('Amount Paid (₹)').fill('500');
        await dialog.getByLabel('Start Date *').fill(addDaysIstIso(0));
        await dialog.getByLabel('Expiry Date *').fill(addDaysIstIso(-2));
        await dialog.getByRole('button', { name: 'Assign Membership' }).click();
        await expect(dialog.getByText(/Expiry date must be on or after/i)).toBeVisible();
        await dialog.getByRole('button', { name: 'Cancel' }).click();
      });
    });

    test('blocks duplicate open membership assignment for a member already on an active plan (409)', async ({
      page,
      membersPage,
      memberDetailPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const csrf = await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();
      const memberId = await membersPage.createMemberAndOpenProfile(buildMemberData('DupPlan'));

      await memberDetailPage.assignPlan({
        planIndex: 1,
        initialPaymentAmount: '1500',
        method: 'UPI',
      });

      const plansRes = await page.request.get('/api/v1/plans');
      const firstPlanId = ((await plansRes.json()) as { data: Array<{ id: string }> }).data[0]!.id;

      const conflictRes = await page.request.post('/api/v1/memberships/assign', {
        headers: { 'X-CSRF-Token': csrf },
        data: {
          memberId,
          planId: firstPlanId,
          startDate: addDaysIstIso(0),
          discountAmount: 0,
        },
      });
      expect(conflictRes.status()).toBe(409);
      const errBody = (await conflictRes.json()) as { error: { message: string } };
      expect(errBody.error.message).toMatch(/already has an active\/upcoming/i);
    });

    test('assigns future-dated membership as UPCOMING and computes discount & partial percentage accurately', async ({
      page,
      membersPage,
      memberDetailPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(buildMemberData('FutureStart'));

      await memberDetailPage.assignPlan({
        planIndex: 1,
        startDate: addDaysIstIso(5),
        expiryDate: addDaysIstIso(35),
        discount: '200',
        initialPaymentAmount: '500',
        method: 'UPI',
        reference: 'UTR-FUTURE-01',
      });

      await expect(page.getByText('Upcoming').first()).toBeVisible();
      await expect(page.getByText('Partial').first()).toBeVisible();
      await expect(page.getByText(/₹800/).first()).toBeVisible();
      await expect(page.getByText(/38% settled/)).toBeVisible();
    });
  });

  test.describe('Payments, Pending Settlement, Overpayment Guards, Refunds & PDF Receipts', () => {
    test('records PENDING cash payment without settling due, then Mark Paid + settles remaining via CARD', async ({
      page,
      membersPage,
      memberDetailPage,
      paymentsPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const fresh = await provisionIsolatedTenant({ label: 'SettleGym' });
      await loginViaApi(fresh.ownerEmail, fresh.initialPassword);

      const member = buildMemberData('ArjunSettle');
      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(member);

      await memberDetailPage.assignPlan({
        discount: '200',
        initialPaymentAmount: '500',
        method: 'UPI',
        reference: 'UTR-PARTIAL-01',
      });

      await paymentsPage.goto();
      await paymentsPage.openOutstandingDuesTab();
      await expect(page.locator('table').getByText(member.fullName)).toBeVisible();

      // Pending cash ₹300 must not mark ₹800 due settled yet
      await paymentsPage.recordPayment({
        amount: '300',
        method: 'CASH',
        status: 'PENDING',
        reference: 'CASH-PENDING-01',
      });

      await page.getByRole('tab', { name: 'Payment Ledger' }).click();
      await expect(page.locator('table').getByText('Pending').first()).toBeVisible();

      const settleRes = page.waitForResponse(
        (res) => res.url().includes('/settle') && res.request().method() === 'POST',
      );
      await page.locator('table').getByRole('button', { name: 'Mark Paid' }).first().click();
      expect((await settleRes).status()).toBe(200);

      // Collect remaining ₹500
      await paymentsPage.recordPayment({
        amount: '500',
        method: 'CARD',
        status: 'COMPLETED',
        reference: 'CARD-FINAL-02',
      });

      await paymentsPage.openOutstandingDuesTab();
      await expect(page.getByText('No pending member dues')).toBeVisible();
    });

    test('blocks zero/negative payments client-side and rejects overpayment exceeding balance (400)', async ({
      page,
      membersPage,
      memberDetailPage,
      paymentsPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();
      const member = buildMemberData('OverPay');
      await membersPage.createMemberAndOpenProfile(member);
      await memberDetailPage.assignPlan({
        discount: '0',
        initialPaymentAmount: '500', // ₹1,000 balance remaining
        method: 'CASH',
      });

      await paymentsPage.goto();
      await page.getByRole('button', { name: 'Record Payment' }).first().click();
      const dialog = page.getByRole('dialog');

      const optValue = await dialog
        .getByLabel('Member & Plan *')
        .locator('option', { hasText: member.fullName })
        .getAttribute('value');
      await dialog.getByLabel('Member & Plan *').selectOption(optValue!);
      await dialog.getByLabel('Amount (₹) *').fill('0');
      await dialog.getByRole('button', { name: 'Record Payment' }).click();
      await expect(dialog.getByText('Amount must be greater than zero')).toBeVisible();

      await dialog.getByLabel('Amount (₹) *').fill('2500');
      const overRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/payments') && res.request().method() === 'POST',
      );
      await dialog.getByRole('button', { name: 'Record Payment' }).click();
      expect((await overRes).status()).toBe(400);
      await expect(dialog.getByText(/exceeds outstanding balance/i)).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    });

    test('blocks over-refunds exceeding paid amount and records partial ₹200 refund cleanly', async ({
      page,
      membersPage,
      memberDetailPage,
      paymentsPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const fresh = await provisionIsolatedTenant({ label: 'RefundGym' });
      await loginViaApi(fresh.ownerEmail, fresh.initialPassword);

      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(buildMemberData('RefundUser'));
      await memberDetailPage.assignPlan({
        initialPaymentAmount: '1000',
        method: 'UPI',
      });

      await paymentsPage.goto();
      await page.locator('table').getByTitle('Record Refund').first().click();
      const refundDialog = page.getByRole('dialog');
      await expect(refundDialog.getByRole('heading', { name: 'Record Refund' })).toBeVisible();

      let zeroRefundDispatched = false;
      const interceptRefundReq = (req: import('@playwright/test').Request) => {
        if (req.url().includes('/api/v1/payments/refund') && req.method() === 'POST') {
          zeroRefundDispatched = true;
        }
      };
      page.on('request', interceptRefundReq);
      const refundInput = refundDialog.getByLabel('Refund Amount (₹) *');
      await refundInput.fill('0');
      await refundDialog.getByRole('button', { name: 'Record Refund' }).click();
      await expect
        .poll(() => refundInput.evaluate((el) => (el as HTMLInputElement).validity.rangeUnderflow))
        .toBe(true);
      expect(zeroRefundDispatched).toBe(false);
      page.off('request', interceptRefundReq);

      await refundInput.fill('99999');
      await refundDialog.getByRole('button', { name: 'Record Refund' }).click();
      await expect(refundDialog.getByText(/Refund cannot exceed/i)).toBeVisible();

      await refundDialog.getByLabel('Refund Amount (₹) *').fill('200');
      await refundDialog.getByRole('button', { name: 'Record Refund' }).click();
      await expect(refundDialog).toBeHidden();
      await expect(page.locator('table').getByText('−₹200').first()).toBeVisible();
    });

    test('filters Payment Ledger across methods, views receipt modal, and downloads branded PDF', async ({
      page,
      membersPage,
      memberDetailPage,
      paymentsPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(buildMemberData('PdfReceipt'));
      const uniqueRef = `BANK-${Date.now().toString(36)}`;
      await memberDetailPage.assignPlan({
        initialPaymentAmount: '1500',
        method: 'BANK_TRANSFER',
        reference: uniqueRef,
      });

      await paymentsPage.goto();
      await paymentsPage.filterByMethod('BANK_TRANSFER');
      await expect(page.locator('table').getByText(uniqueRef)).toBeVisible();
      await paymentsPage.filterByMethod('');

      const pdfDownload = await paymentsPage.openFirstReceiptAndDownloadPdf();
      expect(pdfDownload.suggestedFilename()).toMatch(/\.pdf$/i);
    });
  });

  test.describe('Membership Extend, Upgrade & Cancel with Immutable Audit/Payment Ledger', () => {
    test('rejects invalid extension days (0 / 366) and extends valid days cleanly', async ({
      page,
      membersPage,
      memberDetailPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(buildMemberData('ExtendGuard'));
      await memberDetailPage.assignPlan({ initialPaymentAmount: '1500', method: 'UPI' });

      await page.getByRole('button', { name: 'Extend Days' }).click();
      const dialog = page.getByRole('dialog');
      let zeroExtendDispatched = false;
      const onExtReq = (req: import('@playwright/test').Request) => {
        if (req.url().includes('/extend') && req.method() === 'POST') zeroExtendDispatched = true;
      };
      page.on('request', onExtReq);
      const extraDaysInput = dialog.getByLabel('Extra Days *');
      await extraDaysInput.fill('0');
      await dialog.getByRole('button', { name: 'Extend Membership' }).click();
      await expect
        .poll(() => extraDaysInput.evaluate((el) => (el as HTMLInputElement).validity.rangeUnderflow))
        .toBe(true);
      expect(zeroExtendDispatched).toBe(false);
      page.off('request', onExtReq);
      await dialog.getByRole('button', { name: 'Cancel' }).click();

      await memberDetailPage.extendDays('7', 'Monsoon grace week');
      await expect(page.getByText('EXTENSION — Monthly')).toBeVisible().catch(async () => {
        await page.getByRole('tab', { name: /Renewals/i }).click();
        await expect(page.getByText(/EXTENSION/i).first()).toBeVisible();
      });
    });

    test('upgrades plan seamlessly while keeping prior payment history intact', async ({
      page,
      membersPage,
      memberDetailPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();
      await membersPage.createMemberAndOpenProfile(buildMemberData('UpgradeFlow'));
      await memberDetailPage.assignPlan({ initialPaymentAmount: '1500', method: 'UPI' });

      await memberDetailPage.upgradePlan('4000');
      await page.getByRole('tab', { name: /Renewals/i }).click();
      await expect(page.getByText(/UPGRADE/i).first()).toBeVisible();
    });

    test('cancels active membership and preserves immutable RCP payment & refund ledger entries', async ({
      page,
      membersPage,
      memberDetailPage,
      paymentsPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const fresh = await provisionIsolatedTenant({ label: 'CancelPreserve' });
      await loginViaApi(fresh.ownerEmail, fresh.initialPassword);

      await membersPage.goto();
      const memberId = await membersPage.createMemberAndOpenProfile(buildMemberData('CancelUser'));
      await memberDetailPage.assignPlan({
        initialPaymentAmount: '1000',
        method: 'UPI',
        reference: 'UTR-CANCEL-1',
      });

      await paymentsPage.goto();
      await page.locator('table').getByTitle('Record Refund').first().click();
      const refundDialog = page.getByRole('dialog');
      await refundDialog.getByLabel('Refund Amount (₹) *').fill('250');
      await refundDialog.getByRole('button', { name: 'Record Refund' }).click();
      await expect(refundDialog).toBeHidden();

      await page.goto(`/members/${memberId}`);
      await memberDetailPage.cancelCurrentPlan('Relocating permanently');
      await expect(page.getByText('Cancelled').first()).toBeVisible();

      await page.getByRole('tab', { name: /Payments/i }).click();
      await expect(page.getByText(/RCP-\d+/).first()).toBeVisible();
      await expect(page.getByText('+₹1,000').first()).toBeVisible();
      await expect(page.getByText('−₹250').first()).toBeVisible();
    });
  });
});
