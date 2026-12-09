import { expect, type Page } from '@playwright/test';

export class ReportsPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('/reports');
    await expect(this.page.getByRole('heading', { name: 'Reports & Daily Summaries' })).toBeVisible();
  }

  async selectPeriod(period: 'Daily Summary' | 'Weekly Summary' | 'Monthly Summary') {
    await this.page.getByRole('tab', { name: period }).click();
  }

  async exportFile(type: 'csv' | 'pdf') {
    const downloadPromise = this.page.waitForEvent('download');
    await this.page
      .getByRole('button', { name: type === 'csv' ? 'Export CSV' : 'Export PDF' })
      .click();
    return downloadPromise;
  }
}
