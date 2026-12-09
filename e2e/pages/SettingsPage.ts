import { expect, type Page } from '@playwright/test';

export class SettingsPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('/settings');
    await expect(this.page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  }

  async openTab(
    tab: 'Gym Profile & Localization' | 'User & Security' | 'Notifications' | 'Subscription & Export',
  ) {
    await this.page.getByRole('tab', { name: tab }).click();
  }

  async updateGymDetails(updates: { name?: string; city?: string; thresholdDays?: string }) {
    if (updates.name !== undefined) {
      await this.page.getByLabel('Business Name *').fill(updates.name);
    }
    if (updates.city !== undefined) {
      await this.page.getByLabel('City').fill(updates.city);
    }
    if (updates.thresholdDays !== undefined) {
      await this.page.getByLabel('Expiring Soon Threshold (Days)').fill(updates.thresholdDays);
    }
    const resPromise = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/gyms/current') && res.request().method() === 'PUT',
    );
    await this.page.getByRole('button', { name: 'Save Gym Settings' }).click();
    expect((await resPromise).status()).toBe(200);
  }

  async uploadGymLogo(file: { name: string; mimeType: string; buffer: Buffer }) {
    const resPromise = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/gyms/current/logo') && res.request().method() === 'POST',
    );
    await this.page.locator('input[type="file"]').setInputFiles(file);
    expect((await resPromise).status()).toBe(200);
  }

  async changePassword(currentPassword: string, newPassword: string) {
    await this.openTab('User & Security');
    await this.page.getByLabel('Current Password').fill(currentPassword);
    await this.page.getByLabel('New Password').fill(newPassword);
    const resPromise = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/settings/change-password') && res.request().method() === 'POST',
    );
    await this.page.getByRole('button', { name: 'Change Password' }).click();
    return resPromise;
  }

  async downloadFullBackup() {
    await this.openTab('Subscription & Export');
    const downloadPromise = this.page.waitForEvent('download');
    await this.page.getByRole('button', { name: 'Download Gym Backup (JSON)' }).click();
    return downloadPromise;
  }
}
