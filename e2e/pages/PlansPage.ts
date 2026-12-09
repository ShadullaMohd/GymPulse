import { expect, type Page } from '@playwright/test';
import type { PlanFormData } from '../support/testData';

export class PlansPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('/plans');
    await expect(
      this.page.getByRole('heading', { name: 'Membership Plans', exact: true }),
    ).toBeVisible();
  }

  async openCreatePlanModal() {
    await this.page.getByRole('button', { name: 'Create Plan' }).first().click();
    await expect(this.page.getByRole('dialog')).toBeVisible();
  }

  async fillAndSubmitPlan(data: PlanFormData, mode: 'create' | 'edit' = 'create') {
    const dialog = this.page.getByRole('dialog');
    await dialog.getByLabel('Plan Name *').fill(data.name);
    await dialog.getByLabel('Duration *').fill(data.durationValue);
    await dialog.getByLabel('Unit *').selectOption(data.durationUnit);
    await dialog.getByLabel('Price (₹) *').fill(data.price);
    await dialog.getByLabel('Description').fill(data.description);
    await dialog.getByRole('button', { name: mode === 'create' ? 'Create Plan' : 'Save Plan' }).click();
  }

  async createPlan(data: PlanFormData) {
    await this.openCreatePlanModal();
    const resPromise = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/plans') && res.request().method() === 'POST',
    );
    await this.fillAndSubmitPlan(data, 'create');
    expect((await resPromise).status()).toBe(201);
    await expect(this.page.getByRole('heading', { name: data.name })).toBeVisible();
  }

  async editPlanCard(planName: string, nextPrice: string) {
    const card = this.page.locator('div', { has: this.page.getByRole('heading', { name: planName }) }).filter({
      has: this.page.getByRole('button', { name: 'Edit plan' }),
    }).last();
    await card.getByRole('button', { name: 'Edit plan' }).click();
    const dialog = this.page.getByRole('dialog');
    await dialog.getByLabel('Price (₹) *').fill(nextPrice);
    await dialog.getByRole('button', { name: 'Save Plan' }).click();
    await expect(dialog).toBeHidden();
  }

  async deletePlanCard(planName: string) {
    const card = this.page.locator('div', { has: this.page.getByRole('heading', { name: planName }) }).filter({
      has: this.page.getByRole('button', { name: 'Delete plan' }),
    }).last();
    await card.getByRole('button', { name: 'Delete plan' }).click();
    const dialog = this.page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect(dialog).toBeHidden();
  }
}
