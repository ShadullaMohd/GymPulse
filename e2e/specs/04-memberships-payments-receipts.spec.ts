import { expect, test } from '../fixtures/appFixtures';
import { buildMemberData } from '../support/testData';

test.describe('Memberships, Payments, Refunds, Receipts & Renewal Lifecycle', () => {
  test('executes end-to-end discount assignment, partial payment, pending settlement, refund guard, PDF receipt, and plan transitions', async ({
    page,
    membersPage,
    memberDetailPage,
    paymentsPage,
    expiriesPage,
    provisionIsolatedTenant,
    loginAsOwner,
    pageErrors: _pageErrors,
  }) => {
    const tenant = await provisionIsolatedTenant({ label: 'FinOps' });
    await loginAsOwner(tenant);

    const memberData = buildMemberData('Arjun');
    let memberId = '';

    await test.step('Create member and assign Monthly (₹1,500) with ₹200 discount and ₹500 partial payment', async () => {
      await membersPage.goto();
      memberId = await membersPage.createMemberAndOpenProfile(memberData);

      await memberDetailPage.assignPlan({
        discount: '200',
        initialPaymentAmount: '500',
        method: 'UPI',
        reference: 'UTR-PARTIAL-01',
      });

      await expect(page.getByText('Partial').first()).toBeVisible();
      await expect(page.getByText(/₹800/).first()).toBeVisible();
      await expect(page.getByText(/38% settled/)).toBeVisible();
    });

    await test.step('Collect pending cash payment, settle it as Completed, and collect remaining due cleanly', async () => {
      await paymentsPage.goto();
      await paymentsPage.openOutstandingDuesTab();
      await expect(page.locator('table').getByText(memberData.fullName)).toBeVisible();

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

    await test.step('Filter ledger, open printable receipt modal, download PDF receipt, and enforce max-refund guard', async () => {
      await page.getByRole('tab', { name: 'Payment Ledger' }).click();
      await paymentsPage.filterByMethod('CARD');
      await expect(page.locator('table').getByText('CARD-FINAL-02')).toBeVisible();
      await paymentsPage.filterByMethod('');

      const pdfDownload = await paymentsPage.openFirstReceiptAndDownloadPdf();
      expect(pdfDownload.suggestedFilename()).toMatch(/\.pdf$/i);

      // Attempt refund exceeding total paid amount -> server rejects cleanly inside modal
      await page.locator('table').getByTitle('Record Refund').first().click();
      const refundDialog = page.getByRole('dialog');
      await expect(refundDialog.getByRole('heading', { name: 'Record Refund' })).toBeVisible();
      await refundDialog.getByLabel('Refund Amount (₹) *').fill('99999');
      await refundDialog.getByRole('button', { name: 'Record Refund' }).click();
      await expect(refundDialog.getByText(/exceed|refundable/i)).toBeVisible();

      // Submit valid partial refund ₹200
      await refundDialog.getByLabel('Refund Amount (₹) *').fill('200');
      await refundDialog.getByRole('button', { name: 'Record Refund' }).click();
      await expect(refundDialog).toBeHidden();
      await expect(page.locator('table').getByText('−₹200').first()).toBeVisible();
    });

    await test.step('Execute Extend, Upgrade, Renew from Expiries, and Cancel while preserving payment ledger', async () => {
      await page.goto(`/members/${memberId}`);
      await memberDetailPage.extendDays('5', 'Holiday grace');
      await memberDetailPage.upgradePlan('4000');

      await expiriesPage.goto();
      await expiriesPage.selectTab('Active');
      await expect(page.locator('table').getByText(memberData.fullName).first()).toBeVisible();
      await expiriesPage.renewFirstRow();

      await page.goto(`/members/${memberId}`);
      await memberDetailPage.cancelCurrentPlan('Completed audit');
      await expect(page.getByText('Cancelled').first()).toBeVisible();

      await page.getByRole('tab', { name: /Payments/i }).click();
      await expect(page.getByText(/RCP-\d+/).first()).toBeVisible();
      await expect(page.getByText('−₹200').first()).toBeVisible();
      await expect(page.getByText('+₹500').first()).toBeVisible();
    });
  });
});
