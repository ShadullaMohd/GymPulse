import { expect, type Page } from '@playwright/test';
import type { MemberFormData } from '../support/testData';

export class MembersPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('/members');
    await expect(this.page.getByRole('heading', { name: 'Members', exact: true })).toBeVisible();
  }

  async openAddMemberModal() {
    await this.page.getByRole('button', { name: 'Add Member' }).first().click();
    await expect(this.page.getByRole('dialog')).toBeVisible();
  }

  async fillAndSubmitMemberForm(data: MemberFormData) {
    const dialog = this.page.getByRole('dialog');
    await dialog.getByLabel('Full Name *').fill(data.fullName);
    await dialog.getByLabel('Phone Number *').fill(data.phone);
    if (data.email !== undefined) {
      await dialog.getByLabel('Email (Optional)').fill(data.email);
    }
    if (data.address !== undefined) {
      await dialog.getByLabel('Address').fill(data.address);
    }
    if (data.emergencyContactName !== undefined) {
      await dialog.getByLabel('Emergency Contact Name').fill(data.emergencyContactName);
    }
    if (data.emergencyContactPhone !== undefined) {
      await dialog.getByLabel('Emergency Contact Phone').fill(data.emergencyContactPhone);
    }
    if (data.notes !== undefined) {
      await dialog.getByLabel('Notes').fill(data.notes);
    }
    await dialog.getByRole('button', { name: 'Create Member' }).click();
  }

  async createMemberAndOpenProfile(data: MemberFormData): Promise<string> {
    await this.openAddMemberModal();
    const createRes = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/members') && res.request().method() === 'POST',
    );
    await this.fillAndSubmitMemberForm(data);
    const res = await createRes;
    expect(res.status()).toBe(201);
    await expect(this.page).toHaveURL(/\/members\/.+/);
    await expect(this.page.getByRole('heading', { name: data.fullName })).toBeVisible();
    return this.page.url().split('/').pop()!;
  }

  async search(term: string) {
    await this.page
      .getByPlaceholder('Search by name, phone, or Member ID (e.g. MEM-0001)...')
      .fill(term);
  }

  async filterByStatus(
    status: 'ALL' | 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'NO_PLAN' | 'ARCHIVED',
  ) {
    await this.page.getByLabel('Filter by status').selectOption(status);
  }

  async filterByPaymentStatus(status: 'ALL' | 'PAID' | 'PARTIAL' | 'UNPAID') {
    await this.page.getByLabel('Filter by payment status').selectOption(status);
  }

  async sortBy(option: 'createdAt:desc' | 'fullName:asc' | 'joiningDate:desc' | 'memberCode:asc') {
    await this.page.getByLabel('Sort members').selectOption(option);
  }

  async exportCsv() {
    const downloadPromise = this.page.waitForEvent('download');
    await this.page.getByRole('button', { name: 'Export CSV' }).click();
    return downloadPromise;
  }
}
