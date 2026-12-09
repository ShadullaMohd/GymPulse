import { expect, type Page } from '@playwright/test';

export class DashboardPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('/');
    await expect(this.page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  }

  async selectPreset(label: 'Today' | 'Last 7 Days' | 'This Month' | 'Last Month' | 'Custom') {
    await this.page.getByRole('button', { name: label, exact: true }).click();
  }

  async setCustomRange(fromIso: string, toIso: string) {
    await this.selectPreset('Custom');
    const dateInputs = this.page.locator('input[type="date"]');
    await dateInputs.nth(0).fill(fromIso);
    await dateInputs.nth(1).fill(toIso);
  }
}
