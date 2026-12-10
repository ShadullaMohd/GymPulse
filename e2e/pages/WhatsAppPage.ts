import { expect, type Page } from '@playwright/test';

export class WhatsAppPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('/whatsapp');
    await expect(this.page.getByRole('heading', { name: 'WhatsApp Automation' })).toBeVisible();
  }

  async saveSettings(options: {
    enableAutomation?: boolean;
    phoneNumberId?: string;
    accessToken?: string;
    enableOwnerReport?: boolean;
    ownerNumber?: string;
  }) {
    const enableToggle = this.page
      .locator('div')
      .filter({ has: this.page.getByText('Enable WhatsApp Automation', { exact: true }) })
      .filter({ hasNot: this.page.getByText('Daily Gym Owner Summary via WhatsApp', { exact: true }) })
      .getByRole('checkbox')
      .first();

    if (options.enableAutomation !== undefined) {
      const checked = await enableToggle.isChecked();
      if (checked !== options.enableAutomation) {
        await enableToggle.click();
      }
    }
    if (options.phoneNumberId !== undefined) {
      await this.page.getByLabel('Phone Number ID').fill(options.phoneNumberId);
    }
    if (options.accessToken !== undefined) {
      await this.page.getByLabel('Permanent System Access Token').fill(options.accessToken);
    }
    if (options.enableOwnerReport !== undefined) {
      const ownerToggle = this.page
        .locator('div')
        .filter({ has: this.page.getByText('Daily Gym Owner Summary via WhatsApp', { exact: true }) })
        .filter({ hasNot: this.page.getByText('Enable WhatsApp Automation', { exact: true }) })
        .getByRole('checkbox')
        .first();
      const checked = await ownerToggle.isChecked();
      if (checked !== options.enableOwnerReport) {
        await ownerToggle.click();
      }
    }
    if (options.ownerNumber !== undefined) {
      await this.page.getByLabel('Owner WhatsApp Number').fill(options.ownerNumber);
    }
    await this.page.getByRole('button', { name: 'Save WhatsApp Settings' }).click();
  }

  async openTab(tab: 'API & Reminder Settings' | 'Message Logs' | 'Background Jobs') {
    await this.page.getByRole('tab', { name: tab }).click();
  }
}
