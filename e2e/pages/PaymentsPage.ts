import { expect, type Page } from '@playwright/test';

export class PaymentsPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('/payments');
    await expect(
      this.page.getByRole('heading', { name: 'Payments & Receipts', exact: true }),
    ).toBeVisible();
  }

  async recordPayment(options: {
    amount?: string;
    method?: 'UPI' | 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'OTHER';
    status?: 'COMPLETED' | 'PENDING';
    reference?: string;
    notes?: string;
  }) {
    await this.page.getByRole('button', { name: 'Record Payment' }).first().click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    if (options.amount !== undefined) {
      await dialog.getByLabel('Amount (₹) *').fill(options.amount);
    }
    if (options.method) {
      await dialog.getByLabel('Method *').selectOption(options.method);
    }
    if (options.status) {
      await dialog.getByLabel('Entry Status').selectOption(options.status);
    }
    if (options.reference) {
      await dialog.getByLabel('Reference / UTR').fill(options.reference);
    }
    if (options.notes) {
      await dialog.getByLabel('Notes').fill(options.notes);
    }

    const resPromise = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/payments') && res.request().method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Record Payment' }).click();
    expect((await resPromise).status()).toBe(201);
    await expect(dialog).toBeHidden();
  }

  async openOutstandingDuesTab() {
    await this.page.getByRole('tab', { name: /Outstanding Dues/i }).click();
  }

  async openFirstReceiptAndDownloadPdf() {
    await this.page.locator('table').getByRole('button', { name: 'Receipt' }).first().click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Payment Receipt' })).toBeVisible();
    const downloadPromise = this.page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download PDF' }).click();
    const download = await downloadPromise;
    await dialog.getByRole('button', { name: 'Close' }).click().catch(async () => {
      await this.page.keyboard.press('Escape');
    });
    return download;
  }

  async filterByMethod(method: '' | 'UPI' | 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'OTHER') {
    await this.page.locator('select').nth(0).selectOption(method);
  }
}
