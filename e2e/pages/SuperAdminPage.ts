import { expect, type Page } from '@playwright/test';
import type { ProvisionGymData } from '../support/testData';

export class SuperAdminPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectOverviewVisible() {
    await expect(this.page).toHaveURL('/super-admin');
    await expect(this.page.getByRole('heading', { name: 'Platform Overview' })).toBeVisible();
  }

  async provisionGym(data: ProvisionGymData): Promise<string> {
    await this.page.getByRole('button', { name: 'Provision Gym & Owner' }).click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Owner Full Name *').fill(data.ownerFullName);
    await dialog.getByLabel('Initial Login Password *').fill(data.initialPassword);
    await dialog.getByLabel('Authorized Email').fill(data.ownerEmail);
    await dialog.getByLabel('Authorized Mobile Number').fill(data.ownerPhone);
    await dialog.getByLabel('Gym / Studio Name *').fill(data.gymName);
    await dialog.getByLabel('City').fill(data.city);

    if (data.disableWhatsapp) {
      await dialog.getByRole('button', { name: /WhatsApp Automation/i }).click();
    }

    const createRes = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/super-admin/gyms') && res.request().method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Create Gym & Grant Access' }).click();
    const res = await createRes;
    expect(res.status()).toBe(201);

    await expect(this.page).toHaveURL(/\/super-admin\/gyms\/.+/);
    return this.page.url().split('/').pop()!;
  }

  async setFeatureState(featureKey: string, enabled: boolean) {
    const card = this.page.locator(`[data-feature="${featureKey}"]`);
    await expect(card).toBeVisible();
    const targetBtnName = enabled ? 'Activate Feature' : 'Disable Feature';
    const btn = card.getByRole('button', { name: targetBtnName });
    if (await btn.isVisible()) {
      const patchRes = this.page.waitForResponse(
        (res) => res.url().includes('/features') && res.request().method() === 'PATCH',
      );
      await btn.click();
      expect((await patchRes).status()).toBe(200);
    }
    await expect(card.getByText(enabled ? 'Active' : 'Disabled', { exact: true })).toBeVisible();
  }

  async toggleGymWorkspaceActive(currentlyActive: boolean) {
    const trigger = this.page.getByRole('button', {
      name: currentlyActive ? 'Disable Gym Workspace' : 'Activate Gym Workspace',
    });
    await trigger.click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole('button', { name: currentlyActive ? 'Disable Gym' : 'Activate Gym' })
      .click();
    await expect(
      this.page.getByText(currentlyActive ? 'Workspace Disabled' : 'Workspace Active', { exact: true }),
    ).toBeVisible();
  }

  async authorizeAdditionalUser(params: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    role: 'OWNER' | 'MANAGER' | 'STAFF';
  }) {
    await this.page.getByRole('button', { name: 'Authorize User' }).click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByPlaceholder('Staff or Manager Name').fill(params.fullName);
    await dialog.getByRole('combobox').selectOption(params.role);
    await dialog.getByPlaceholder('staff@gym.in').fill(params.email);
    await dialog.getByPlaceholder('9876543210').fill(params.phone);
    await dialog.locator('input[type="password"]').fill(params.password);
    await dialog.getByRole('button', { name: 'Grant Access' }).click();
    await expect(this.page.getByText(params.fullName).first()).toBeVisible();
  }
}
