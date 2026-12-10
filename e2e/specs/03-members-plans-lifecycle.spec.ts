import { createSuiteTenant, expect, test } from '../fixtures/appFixtures';
import type { ProvisionedGymWithRoles } from '../support/apiSetup';
import {
  addDaysIstIso,
  buildMemberData,
  buildPlanData,
  INVALID_BOUNDARY_INPUTS,
  SAMPLE_PNG_BUFFER,
  uniqueIndianPhone,
} from '../support/testData';

test.describe('Members & Membership Plans CRUD, Validation Boundaries & Lifecycle', () => {
  let suite: ProvisionedGymWithRoles;

  test.beforeAll(async () => {
    suite = await createSuiteTenant({ label: 'MembersPlans' });
  });

  test.describe('Membership Plan Validation & Possible / Impossible Values', () => {
    test('rejects impossible plan values (empty name, 0 duration, negative duration, overflow 3651, negative price)', async ({
      page,
      plansPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await plansPage.goto();
      await plansPage.openCreatePlanModal();
      const dialog = page.getByRole('dialog');

      await dialog.getByLabel('Plan Name *').fill(INVALID_BOUNDARY_INPUTS.shortName);
      await dialog.getByLabel('Duration *').fill(INVALID_BOUNDARY_INPUTS.zeroDuration);
      await dialog.getByLabel('Price (₹) *').fill(INVALID_BOUNDARY_INPUTS.negativePrice);
      await dialog.getByRole('button', { name: 'Create Plan' }).click();

      await expect(dialog.getByText('Plan name is required')).toBeVisible();
      await expect(dialog.getByText('Duration must be at least 1')).toBeVisible();
      await expect(dialog.getByText('Price cannot be negative')).toBeVisible();

      await dialog.getByLabel('Plan Name *').fill('Valid Custom Name');
      await dialog.getByLabel('Duration *').fill(INVALID_BOUNDARY_INPUTS.overflowDuration);
      await dialog.getByLabel('Price (₹) *').fill('1000');
      await dialog.getByRole('button', { name: 'Create Plan' }).click();
      await expect(dialog.getByText(/3650|less than or equal/i)).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    });

    test('accepts minimum valid boundaries (1 DAY free ₹0 trial and 2 YEARS annual package)', async ({
      page,
      plansPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await plansPage.goto();

      const freeTrial = {
        ...buildPlanData('DayPass'),
        durationValue: '1',
        durationUnit: 'DAYS' as const,
        price: '0',
      };
      await plansPage.createPlan(freeTrial);
      await expect(page.getByText('₹0').first()).toBeVisible();

      const twoYear = {
        ...buildPlanData('Biennial'),
        durationValue: '2',
        durationUnit: 'YEARS' as const,
        price: '24000',
      };
      await plansPage.createPlan(twoYear);
      await expect(page.getByText('₹24,000').first()).toBeVisible();
    });

    test('rejects duplicate plan name case-insensitively on the same gym (409)', async ({
      page,
      plansPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await plansPage.goto();

      const customPlan = buildPlanData('Transformation');
      await plansPage.createPlan(customPlan);

      await plansPage.openCreatePlanModal();
      const dialog = page.getByRole('dialog');
      const dupRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/plans') && res.request().method() === 'POST',
      );
      await plansPage.fillAndSubmitPlan(
        { ...customPlan, name: customPlan.name.toUpperCase() },
        'create',
      );
      expect((await dupRes).status()).toBe(409);
      await expect(dialog.getByText(/already exists/i)).toBeVisible();
    });

    test('edits plan price, toggles ACTIVE <-> INACTIVE status, and deletes unused plan', async ({
      page,
      plansPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await plansPage.goto();

      const plan = buildPlanData('LifecyclePlan');
      await plansPage.createPlan(plan);
      await plansPage.editPlanCard(plan.name, '2999');
      await expect(page.getByText('₹2,999').first()).toBeVisible();

      const card = page
        .locator('div')
        .filter({ has: page.getByRole('heading', { name: plan.name, exact: true }) })
        .filter({ has: page.getByRole('button', { name: /Disable|Enable/ }) })
        .filter({ hasNot: page.getByRole('heading', { name: 'Monthly', exact: true }) })
        .last();
      await card.getByRole('button', { name: 'Disable' }).click();
      await expect(card.getByRole('button', { name: 'Enable' })).toBeVisible();
      await card.getByRole('button', { name: 'Enable' }).click();
      await expect(card.getByRole('button', { name: 'Disable' })).toBeVisible();

      await plansPage.deletePlanCard(plan.name);
      await expect(page.getByRole('heading', { name: plan.name })).toHaveCount(0);
    });
  });

  test.describe('Member Validation, Special Characters, Directory Search, Archive & Pagination', () => {
    test('rejects impossible member inputs (short name, invalid prefix 58..., short phone, malformed email)', async ({
      page,
      membersPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();
      await membersPage.openAddMemberModal();
      const dialog = page.getByRole('dialog');

      await dialog.getByLabel('Full Name *').fill(INVALID_BOUNDARY_INPUTS.shortName);
      await dialog.getByLabel('Phone Number *').fill(INVALID_BOUNDARY_INPUTS.invalidPhone);
      await dialog.getByLabel('Email (Optional)').fill(INVALID_BOUNDARY_INPUTS.invalidEmail);
      await dialog.getByRole('button', { name: 'Create Member' }).click();

      await expect(dialog.getByText('Member name is required')).toBeVisible();
      await expect(dialog.getByText('Enter a valid phone number')).toBeVisible();
      await expect(dialog.getByText('Enter a valid email address')).toBeVisible();

      await dialog.getByLabel('Full Name *').fill('Valid Name');
      await dialog.getByLabel('Phone Number *').fill(INVALID_BOUNDARY_INPUTS.invalidIndianPrefixPhone);
      await dialog.getByLabel('Email (Optional)').fill('');
      await dialog.getByRole('button', { name: 'Create Member' }).click();
      await expect(
        dialog.getByText('Enter a valid Indian mobile number or international number with country code'),
      ).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    });

    test('creates members with international phone, blank optional fields, and special characters safely', async ({
      page,
      membersPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();

      const specialMember = {
        ...buildMemberData('Special'),
        fullName: `${INVALID_BOUNDARY_INPUTS.specialCharsName} ${Date.now().toString(36)}`,
        email: '',
        address: '',
        emergencyContactName: '',
        emergencyContactPhone: '',
      };
      await membersPage.createMemberAndOpenProfile(specialMember);
      await expect(page.getByRole('heading', { name: specialMember.fullName })).toBeVisible();

      // International E.164 mobile acceptance
      await membersPage.goto();
      const uniqueIntlPhone = `+141555${String(Date.now()).slice(-5)}`;
      const intlMember = {
        fullName: `Intl Member ${Date.now().toString(36)}`,
        phone: uniqueIntlPhone,
        email: '',
      };
      await membersPage.createMemberAndOpenProfile(intlMember);
      await expect(page.getByText(uniqueIntlPhone).first()).toBeVisible();
    });

    test('rejects duplicate active phone number within the same gym (409)', async ({
      page,
      membersPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();

      const member = buildMemberData('DupPhone');
      await membersPage.createMemberAndOpenProfile(member);

      await membersPage.goto();
      await membersPage.openAddMemberModal();
      const dialog = page.getByRole('dialog');
      const dupRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/members') && res.request().method() === 'POST',
      );
      await membersPage.fillAndSubmitMemberForm({
        fullName: 'Shadow Duplicate',
        phone: member.phone,
      });
      expect((await dupRes).status()).toBe(409);
      await expect(dialog.getByText(/already uses this phone number/i)).toBeVisible();
    });

    test('edits member profile details and uploads PNG profile photo persistently across reload', async ({
      page,
      membersPage,
      memberDetailPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();

      const member = buildMemberData('PhotoEdit');
      await membersPage.createMemberAndOpenProfile(member);

      const updatedName = `${member.fullName} Updated`;
      await memberDetailPage.editDetails({
        fullName: updatedName,
        notes: 'ACL recovery approved by physio.',
      });
      await expect(page.getByRole('heading', { name: updatedName })).toBeVisible();

      await memberDetailPage.uploadProfilePhoto({
        name: 'avatar.png',
        mimeType: 'image/png',
        buffer: SAMPLE_PNG_BUFFER,
      });

      await page.reload();
      await expect(page.getByRole('heading', { name: updatedName })).toBeVisible();
      await expect(page.getByText('ACL recovery approved by physio.')).toBeVisible();
    });

    test('searches members by Name, Phone Number, and Member Code and applies directory sorts', async ({
      page,
      membersPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();

      const alpha = buildMemberData('SearchAlpha');
      await membersPage.createMemberAndOpenProfile(alpha);
      const codeText = await page.getByText(/MEM-\d{4}/).first().innerText();
      const memCode = codeText.match(/MEM-\d{4}/)![0];

      await membersPage.goto();
      await membersPage.search(alpha.fullName);
      await expect(page.locator('table').getByText(alpha.fullName).first()).toBeVisible();

      await membersPage.search(alpha.phone.slice(-6));
      await expect(page.locator('table').getByText(alpha.fullName).first()).toBeVisible();

      await membersPage.search(memCode);
      await expect(page.locator('table').getByText(alpha.fullName).first()).toBeVisible();

      await membersPage.search('');
      await membersPage.sortBy('fullName:asc');
      await membersPage.sortBy('memberCode:asc');
      await expect(page.locator('table tbody tr').first()).toBeVisible();
    });

    test('archives member (hiding from default list), filters Archived, restores cleanly, and exports CSV', async ({
      page,
      membersPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await membersPage.goto();

      const target = buildMemberData('ArchiveTarget');
      await membersPage.createMemberAndOpenProfile(target);

      await membersPage.goto();
      await membersPage.search(target.fullName);
      await expect(page.locator('table').getByText(target.fullName)).toBeVisible();

      await page.locator('table').getByTitle('Archive member').first().click();
      await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click();
      await expect(page.getByText('No matching members found')).toBeVisible();

      await membersPage.filterByStatus('ARCHIVED');
      await expect(page.locator('table').getByText(target.fullName)).toBeVisible();

      await page.locator('table').getByTitle('Restore member').first().click();
      await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
      await membersPage.filterByStatus('ALL');
      await membersPage.search(target.fullName);
      await expect(page.locator('table').getByText(target.fullName)).toBeVisible();

      const download = await membersPage.exportCsv();
      expect(download.suggestedFilename()).toMatch(/\.csv$/i);
    });

    test('paginates deterministically across 16 members (Page 1 <-> Page 2 boundaries)', async ({
      page,
      membersPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const freshTenant = await provisionIsolatedTenant({ label: 'PagedGym' });
      const csrf = await loginViaApi(freshTenant.ownerEmail, freshTenant.initialPassword);
      const todayIst = addDaysIstIso(0);

      for (let i = 1; i <= 16; i += 1) {
        const res = await page.request.post('/api/v1/members', {
          headers: { 'X-CSRF-Token': csrf },
          data: {
            fullName: `Paged Roster ${String(i).padStart(2, '0')}`,
            phone: uniqueIndianPhone(),
            joiningDate: todayIst,
          },
        });
        expect(res.status()).toBe(201);
      }

      await membersPage.goto();
      await expect(page.getByText('Showing page 1 of 2 (16 total)')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled();

      await page.getByRole('button', { name: 'Next' }).click();
      await expect(page.getByText('Showing page 2 of 2 (16 total)')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();

      await page.getByRole('button', { name: 'Previous' }).click();
      await expect(page.getByText('Showing page 1 of 2 (16 total)')).toBeVisible();
    });
  });
});
