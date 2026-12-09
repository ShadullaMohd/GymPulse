import { expect, test } from '../fixtures/appFixtures';
import { buildMemberData } from '../support/testData';

test.describe('API Resilience, Edge Cases, Double-Submit Guards & Cross-Device Responsive QA', () => {
  test('handles API 500 errors, offline failures, empty search states, rapid submission guard, and mid-workflow refresh', async ({
    page,
    dashboardPage,
    membersPage,
    paymentsPage,
    provisionIsolatedTenant,
    loginAsOwner,
    pageErrors: _pageErrors,
  }) => {
    const tenant = await provisionIsolatedTenant({ label: 'ResilienceQA' });
    await loginAsOwner(tenant);

    await test.step('Render graceful Dashboard error state on API 500 and recover via Retry', async () => {
      let failDashboard = true;
      await page.route(/\/api\/v1\/dashboard/, async (route) => {
        if (failDashboard) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              success: false,
              error: { code: 'INTERNAL_ERROR', message: 'Simulated database error' },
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
      await page.unroute(/\/api\/v1\/dashboard/);
    });

    await test.step('Render graceful error alert on Members network abort and clean empty states', async () => {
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

    await test.step('Prevent accidental duplicate member submission while POST is in flight and preserve state on refresh', async () => {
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

      const submitBtn = dialog.getByRole('button', { name: 'Create Member' });
      await submitBtn.click();
      await postIntercepted;
      // While POST is in flight, button disables immediately and blocks rapid second submit
      await expect(dialog.locator('button[type="submit"]')).toBeDisabled();
      releasePost();

      await expect(page).toHaveURL(/\/members\/.+/);
      expect(postCount).toBe(1);
      await page.unroute('**/api/v1/members');

      // Refresh mid-workflow confirms saved record persists from database
      await page.reload();
      await expect(page.getByRole('heading', { name: m.fullName })).toBeVisible();
    });

    await test.step('Verify Payments empty ledger state renders gracefully', async () => {
      await paymentsPage.goto();
      await expect(page.getByText('No payments recorded')).toBeVisible();
    });

    void dashboardPage;
  });

  test('verifies PWA manifest, service worker, tablet drawer, mobile bottom nav, and zero horizontal overflow across viewports', async ({
    page,
    navShell,
    provisionIsolatedTenant,
    loginAsOwner,
    pageErrors: _pageErrors,
  }) => {
    const tenant = await provisionIsolatedTenant({ label: 'ResponsiveQA' });
    await loginAsOwner(tenant);

    await test.step('Validate PWA manifest and service worker availability', async () => {
      const manifestRes = await page.request.get('/manifest.webmanifest');
      expect(manifestRes.status()).toBe(200);
      const manifest = await manifestRes.json();
      expect(manifest.display).toBe('standalone');
      expect(manifest.short_name).toBe('GymPulse');

      const swRes = await page.request.get('/sw.js');
      expect(swRes.status()).toBe(200);
    });

    await test.step('Validate desktop, laptop, tablet, mobile, and 320px viewports have zero horizontal overflow', async () => {
      const viewports = [
        { name: 'desktop', width: 1440, height: 900, routes: ['/', '/members', '/payments'] },
        { name: 'laptop', width: 1024, height: 768, routes: ['/', '/members'] },
        { name: 'tablet', width: 768, height: 1024, routes: ['/', '/members', '/expiries'] },
        {
          name: 'mobile',
          width: 375,
          height: 812,
          routes: ['/', '/members', '/expiries', '/payments', '/reports', '/settings'],
        },
        { name: 'small-mobile', width: 320, height: 640, routes: ['/', '/members', '/settings'] },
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

    await test.step('Verify tablet collapsible drawer and mobile bottom navigation + Install Now sheet', async () => {
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.goto('/');
      await navShell.openTabletDrawer();
      await page.getByRole('link', { name: 'Reports' }).first().click();
      await expect(page).toHaveURL('/reports');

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
