import { expect, type Page } from '@playwright/test';

export class MemberDetailPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async assignPlan(options: {
    planIndex?: number;
    startDate?: string;
    expiryDate?: string;
    discount?: string;
    initialPaymentAmount?: string;
    method?: 'UPI' | 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'OTHER';
    reference?: string;
    notes?: string;
  }) {
    const firstPlanBtn = this.page.getByRole('button', { name: 'Assign First Plan' });
    if (await firstPlanBtn.isVisible()) {
      await firstPlanBtn.click();
    } else {
      await this.page.getByRole('button', { name: 'Assign Membership' }).click();
    }
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    if (options.planIndex !== undefined) {
      await dialog.getByLabel('Membership Plan *').selectOption({ index: options.planIndex });
    }
    if (options.startDate !== undefined) {
      await dialog.getByLabel('Start Date *').fill(options.startDate);
    }
    if (options.expiryDate !== undefined) {
      await dialog.getByLabel('Expiry Date *').fill(options.expiryDate);
    }
    if (options.discount !== undefined) {
      await dialog.getByLabel('Discount (₹)').fill(options.discount);
    }
    if (options.initialPaymentAmount !== undefined) {
      await dialog.getByLabel('Amount Paid (₹)').fill(options.initialPaymentAmount);
    }
    if (options.method) {
      await dialog.getByLabel('Payment Method').selectOption(options.method);
    }
    if (options.reference) {
      await dialog.getByLabel('Transaction Ref / UTR (Optional)').fill(options.reference);
    }
    if (options.notes) {
      await dialog.getByLabel('Notes').fill(options.notes);
    }

    const assignRes = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/memberships/assign') && res.request().method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Assign Membership' }).click();
    expect((await assignRes).status()).toBe(201);
  }

  async editDetails(updates: { fullName?: string; notes?: string }) {
    await this.page.getByRole('button', { name: 'Edit Details' }).click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    if (updates.fullName !== undefined) {
      await dialog.getByLabel('Full Name *').fill(updates.fullName);
    }
    if (updates.notes !== undefined) {
      await dialog.getByLabel('Notes').fill(updates.notes);
    }
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
  }

  async uploadProfilePhoto(file: { name: string; mimeType: string; buffer: Buffer }) {
    const uploadRes = this.page.waitForResponse(
      (res) => res.url().includes('/photo') && res.request().method() === 'POST',
    );
    await this.page.locator('input[type="file"]').setInputFiles(file);
    expect((await uploadRes).status()).toBe(200);
  }

  async extendDays(days: string, notes = 'Travel freeze') {
    await this.page.getByRole('button', { name: 'Extend Days' }).click();
    const dialog = this.page.getByRole('dialog');
    await dialog.getByLabel('Extra Days *').fill(days);
    await dialog.getByLabel('Reason / Notes').fill(notes);
    await dialog.getByRole('button', { name: 'Extend Membership' }).click();
    await expect(dialog).toBeHidden();
  }

  async upgradePlan(initialPayment?: string) {
    await this.page.getByRole('button', { name: 'Change / Upgrade' }).click();
    const dialog = this.page.getByRole('dialog');
    if (initialPayment !== undefined) {
      await dialog.getByLabel('Initial Payment (₹)').fill(initialPayment);
    }
    await dialog.getByRole('button', { name: 'Confirm Upgrade' }).click();
    await expect(dialog).toBeHidden();
  }

  async cancelCurrentPlan(reason = 'Relocated to another city') {
    await this.page.getByRole('button', { name: 'Cancel Plan' }).click();
    const dialog = this.page.getByRole('dialog');
    await dialog.getByLabel('Reason (Optional)').fill(reason);
    await dialog.getByRole('button', { name: 'Confirm Cancel' }).click();
    await expect(dialog).toBeHidden();
  }

  async archiveOrRestore(action: 'Archive' | 'Restore') {
    await this.page.getByRole('button', { name: action }).first().click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: action }).click();
    await expect(dialog).toBeHidden();
  }
}
