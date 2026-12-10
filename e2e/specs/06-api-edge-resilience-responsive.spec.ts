import { createSuiteTenant, expect, test } from '../fixtures/appFixtures';
import type { ProvisionedGymWithRoles } from '../support/apiSetup';
import { buildMemberData } from '../support/testData';

test.describe('API Resilience, Empty States, Double-Submit Guards & Cross-Device Responsive QA', () => {
  let suite: ProvisionedGymWithRoles;

  test.beforeAll(async () => {
    suite = await createSuiteTenant({ label: 'RespSuite' });
  });

  test.describe('Network Faults, Empty States & Concurrency Guards', () => {
    test('renders graceful Dashboard error card on API 500 and recovers on Retry', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();

      let failDashboard = true;
      await page.route(/\/api\/v1\/dashboard/, async (route) => {
        if (failDashboard) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              success: false,
              error: { code: 'INTERNAL_ERROR', message: 'Simulated database outage' },
            }),
          });
          return;
        }
        await route.continue();
      });

      await page.reload();
      await expect(page.getByText('Unable to load dashboard analytics')).toBeVisible();

      failDashboard = false;
      await page.getByRole('button', { name: 'Retry' }).click();
      await expect(page.getByText('Total Members')).toBeVisible();
    });

    test('renders network abort fallback and empty directory / empty search states on Members', async ({
      page,
      membersPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const emptyGym = await provisionIsolatedTenant({ label: 'EmptyDir' });
      await loginViaApi(emptyGym.ownerEmail, emptyGym.initialPassword);

      await page.route('**/api/v1/members**', async (route) => {
        if (route.request().method() === 'GET' && !route.request().url().includes('/members/')) {
          await route.abort('failed');
          return;
        }
        await route.continue();
      });

      await page.goto('/members');
      await expect(
        page.getByText('Failed to load members. Please refresh and try again.'),
      ).toBeVisible();
      await page.unroute('**/api/v1/members**');

      await page.reload();
      await expect(page.getByText('No members yet')).toBeVisible();

      await membersPage.search('no_such_member_xyz_999');
      await expect(page.getByText('No matching members found')).toBeVisible();
    });

    test('renders clean empty states on Payments Ledger and Outstanding Dues on new workspace', async ({
      page,
      paymentsPage,
      provisionIsolatedTenant,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      const emptyGym = await provisionIsolatedTenant({ label: 'EmptyPay' });
      await loginViaApi(emptyGym.ownerEmail, emptyGym.initialPassword);

      await paymentsPage.goto();
      await expect(page.getByText('No payments recorded')).toBeVisible();
      await paymentsPage.openOutstandingDuesTab();
      await expect(page.getByText('No pending member dues')).toBeVisible();
    });

    test('disables Create Member button while POST is in flight and persists record across refresh', async ({
      page,
      membersPage,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      const m = buildMemberData('Idempotent');
      let postCount = 0;
      let releasePost!: () => void;
      const postGate = new Promise<void>((resolve) => {
        releasePost = resolve;
      });
      let notifyIntercepted!: () => void;
      const postIntercepted = new Promise<void>((resolve) => {
        notifyIntercepted = resolve;
      });

      await page.route('**/api/v1/members', async (route) => {
        if (route.request().method() === 'POST') {
          postCount += 1;
          notifyIntercepted();
          await postGate;
          await route.continue();
          return;
        }
        await route.continue();
      });

      await membersPage.goto();
      await membersPage.openAddMemberModal();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Full Name *').fill(m.fullName);
      await dialog.getByLabel('Phone Number *').fill(m.phone);

      await dialog.getByRole('button', { name: 'Create Member' }).click();
      await postIntercepted;
      await expect(dialog.locator('button[type="submit"]')).toBeDisabled();
      releasePost();

      await expect(page).toHaveURL(/\/members\/.+/);
      expect(postCount).toBe(1);
      await page.unroute('**/api/v1/members');

      await page.reload();
      await expect(page.getByRole('heading', { name: m.fullName })).toBeVisible();
    });
  });

  test.describe('PWA Assets & Responsive Layouts (1440px Desktop to 320px Mobile)', () => {
    test('exposes valid standalone PWA manifest and service worker script', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      const manifestRes = await page.request.get('/manifest.webmanifest');
      expect(manifestRes.status()).toBe(200);
      const manifest = (await manifestRes.json()) as { display: string; short_name: string };
      expect(manifest.display).toBe('standalone');
      expect(manifest.short_name).toBe('GymPulse');

      const swRes = await page.request.get('/sw.js');
      expect(swRes.status()).toBe(200);
    });

    test('enforces zero horizontal overflow on Desktop (1440px) and Laptop (1024px) viewports', async ({
      page,
      navShell,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      const viewports = [
        { name: 'desktop', width: 1440, height: 900, routes: ['/', '/members', '/payments', '/expiries'] },
        { name: 'laptop', width: 1024, height: 768, routes: ['/', '/members', '/reports'] },
      ];
      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        for (const route of vp.routes) {
          await page.goto(route);
          await expect(page.locator('h1').first()).toBeVisible();
          await navShell.verifyNoHorizontalOverflow(`${route} (${vp.name})`);
        }
      }
    });

    test('renders collapsible Tablet drawer (768px) cleanly with zero horizontal overflow', async ({
      page,
      navShell,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await page.setViewportSize({ width: 768, height: 1024 });

      for (const route of ['/', '/members', '/expiries']) {
        await page.goto(route);
        await expect(page.locator('h1').first()).toBeVisible();
        await navShell.verifyNoHorizontalOverflow(`${route} (tablet)`);
      }

      await page.goto('/');
      await navShell.openTabletDrawer();
      await page.getByRole('link', { name: 'Reports' }).first().click();
      await expect(page).toHaveURL('/reports');
    });

    test('renders Mobile bottom nav bar, Install Now sheet & zero overflow at 375px and 320px', async ({
      page,
      navShell,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);

      for (const vp of [
        { name: 'mobile', width: 375, height: 812, routes: ['/', '/members', '/expiries', '/payments', '/reports', '/settings'] },
        { name: 'small-mobile', width: 320, height: 640, routes: ['/', '/members', '/settings'] },
      ]) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        for (const route of vp.routes) {
          await page.goto(route);
          await expect(page.locator('h1').first()).toBeVisible();
          await navShell.verifyNoHorizontalOverflow(`${route} (${vp.name})`);
        }
      }

      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto('/');
      await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();

      await page.getByRole('button', { name: 'Install Now' }).first().click();
      await expect(page.getByRole('heading', { name: 'Install GymPulse App' })).toBeVisible();
      await page.getByRole('button', { name: 'Got It' }).click();

      await navShell.openMobileMoreSheet();
      await page.getByRole('button', { name: 'Sign Out' }).click();
      await expect(page).toHaveURL('/login');
    });
  });
});
