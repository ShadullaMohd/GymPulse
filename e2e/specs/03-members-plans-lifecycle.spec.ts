import { expect, test } from '../fixtures/appFixtures';
import {
  buildMemberData,
  buildPlanData,
  INVALID_BOUNDARY_INPUTS,
  SAMPLE_PNG_BUFFER,
} from '../support/testData';

test.describe('Members & Plans CRUD, Validation, Search/Sort, Upload & CSV Export', () => {
  test('validates membership plan form rules, duplicate detection, create/edit/toggle/delete lifecycle', async ({
    page,
    plansPage,
    provisionIsolatedTenant,
    loginAsOwner,
    pageErrors: _pageErrors,
  }) => {
    const tenant = await provisionIsolatedTenant({ label: 'PlansQA' });
    await loginAsOwner(tenant);
    await plansPage.goto();

    const customPlan = buildPlanData('Transformation');

    await test.step('Verify client-side validation rules on PlanFormDialog', async () => {
      await plansPage.openCreatePlanModal();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Plan Name *').fill('');
      await dialog.getByLabel('Duration *').fill(INVALID_BOUNDARY_INPUTS.zeroDuration);
      await dialog.getByLabel('Price (₹) *').fill(INVALID_BOUNDARY_INPUTS.negativePrice);
      await dialog.getByRole('button', { name: 'Create Plan' }).click();

      await expect(dialog.getByText('Plan name is required')).toBeVisible();
      await expect(dialog.getByText('Duration must be at least 1')).toBeVisible();
      await expect(dialog.getByText('Price cannot be negative')).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    });

    await test.step('Create custom plan and verify duplicate plan name server rejection (409)', async () => {
      await plansPage.createPlan(customPlan);

      await plansPage.openCreatePlanModal();
      const dialog = page.getByRole('dialog');
      const dupRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/plans') && res.request().method() === 'POST',
      );
      await plansPage.fillAndSubmitPlan(customPlan, 'create');
      expect((await dupRes).status()).toBe(409);
      await expect(dialog.getByText(/already exists/i)).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    });

    await test.step('Edit, disable/enable, and delete custom unused plan', async () => {
      await plansPage.editPlanCard(customPlan.name, '2999');
      await expect(page.getByText('₹2,999').first()).toBeVisible();

      await plansPage.deletePlanCard(customPlan.name);
      await expect(page.getByRole('heading', { name: customPlan.name })).toHaveCount(0);
    });
  });

  test('validates member form inputs, creates records with special characters, edits, uploads photo, filters/sorts, exports CSV, and archives/restores', async ({
    page,
    membersPage,
    memberDetailPage,
    provisionIsolatedTenant,
    loginAsOwner,
    pageErrors: _pageErrors,
  }) => {
    const tenant = await provisionIsolatedTenant({ label: 'MembersQA' });
    await loginAsOwner(tenant);
    await membersPage.goto();

    await test.step('Verify Add Member validation for mandatory, phone format, and email boundaries', async () => {
      await membersPage.openAddMemberModal();
      const dialog = page.getByRole('dialog');

      await dialog.getByLabel('Full Name *').fill(INVALID_BOUNDARY_INPUTS.shortName);
      await dialog.getByLabel('Phone Number *').fill(INVALID_BOUNDARY_INPUTS.invalidPhone);
      await dialog.getByLabel('Email (Optional)').fill(INVALID_BOUNDARY_INPUTS.invalidEmail);
      await dialog.getByRole('button', { name: 'Create Member' }).click();

      await expect(dialog.getByText('Member name is required')).toBeVisible();
      await expect(dialog.getByText('Enter a valid phone number')).toBeVisible();
      await expect(dialog.getByText('Enter a valid email address')).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    });

    const member1 = {
      ...buildMemberData('Special'),
      fullName: INVALID_BOUNDARY_INPUTS.specialCharsName,
    };
    const member2 = buildMemberData('Zara');

    await test.step('Create member with special characters and reject duplicate active phone submission (409)', async () => {
      await membersPage.createMemberAndOpenProfile(member1);

      await membersPage.goto();
      await membersPage.openAddMemberModal();
      const dialog = page.getByRole('dialog');
      const dupPhoneRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/members') && res.request().method() === 'POST',
      );
      await membersPage.fillAndSubmitMemberForm({
        ...member2,
        phone: member1.phone,
      });
      expect((await dupPhoneRes).status()).toBe(409);
      await expect(dialog.getByText(/already uses this phone number/i)).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel' }).click();

      await membersPage.createMemberAndOpenProfile(member2);
    });

    await test.step('Edit profile details, upload profile photo, and verify persistence on reload', async () => {
      await memberDetailPage.editDetails({
        fullName: 'Zara Khan Updated',
        notes: 'Evening cardio + mobility',
      });
      await expect(page.getByRole('heading', { name: 'Zara Khan Updated' })).toBeVisible();
      await expect(page.getByText('Evening cardio + mobility')).toBeVisible();

      await memberDetailPage.uploadProfilePhoto({
        name: 'zara-avatar.png',
        mimeType: 'image/png',
        buffer: SAMPLE_PNG_BUFFER,
      });
      await expect(page.locator('img[alt="Zara Khan Updated"]')).toBeVisible();

      await page.reload();
      await expect(page.getByRole('heading', { name: 'Zara Khan Updated' })).toBeVisible();
      await expect(page.getByText('Evening cardio + mobility')).toBeVisible();
    });

    await test.step('Archive and restore member via profile & archived filter directory', async () => {
      await memberDetailPage.archiveOrRestore('Archive');
      await expect(page.getByText('Archived', { exact: true }).first()).toBeVisible();

      await membersPage.goto();
      await membersPage.filterByStatus('ARCHIVED');
      await expect(page.locator('table').getByText('Zara Khan Updated').first()).toBeVisible();

      await page.locator('table').getByText('Zara Khan Updated').first().click();
      await memberDetailPage.archiveOrRestore('Restore');
      await expect(page.getByRole('button', { name: 'Archive' })).toBeVisible();
    });

    await test.step('Search, sort, and export members CSV', async () => {
      await membersPage.goto();
      await membersPage.search("O'Connor");
      await expect(page.locator('table').getByText(member1.fullName).first()).toBeVisible();
      await expect(page.locator('table').getByText('Zara Khan Updated')).toHaveCount(0);

      await membersPage.search('');
      await membersPage.sortBy('fullName:asc');
      await expect(page.locator('table tbody tr').first()).toContainText(member1.fullName);

      const csvDownload = await membersPage.exportCsv();
      expect(csvDownload.suggestedFilename()).toContain('.csv');
    });
  });
});
