import { expect, type Page } from '@playwright/test';

export class ExpiriesPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('/expiries');
    await expect(
      this.page.getByRole('heading', { name: /Membership Expiries|Expiries/i }),
    ).toBeVisible();
  }

  async selectTab(tab: 'Expiring Soon' | 'Expired' | 'Active') {
    await this.page.getByRole('tab', { name: new RegExp(tab, 'i') }).click();
  }

  async search(term: string) {
    await this.page.getByRole('textbox').first().fill(term);
  }

  async renewFirstRow(initialPayment?: string) {
    await this.page.locator('table').getByRole('button', { name: 'Renew' }).first().click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    if (initialPayment !== undefined) {
      await dialog.locator('#renewPayAmt').fill(initialPayment).catch(() => undefined);
    }
    const resPromise = this.page.waitForResponse(
      (res) => res.url().includes('/renew') && res.request().method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Confirm Renewal' }).click();
    expect((await resPromise).status()).toBe(201);
    await expect(dialog).toBeHidden();
  }
}
