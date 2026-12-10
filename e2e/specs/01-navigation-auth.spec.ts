import { createSuiteTenant, expect, test } from '../fixtures/appFixtures';
import type { ProvisionedGymWithRoles } from '../support/apiSetup';
import { INVALID_BOUNDARY_INPUTS } from '../support/testData';

test.describe('Application Navigation & Authentication Security', () => {
  let suite: ProvisionedGymWithRoles;

  test.beforeAll(async () => {
    suite = await createSuiteTenant({ label: 'NavAuth' });
  });

  test.describe('Unauthenticated Route Protection & Theme System', () => {
    test('redirects /register, all tenant routes, /super-admin, and unknown routes to /login', async ({
      page,
      pageErrors: _pageErrors,
    }) => {
      const protectedPaths = [
        '/register',
        '/',
        '/members',
        '/expiries',
        '/plans',
        '/payments',
        '/reports',
        '/whatsapp',
        '/settings',
        '/audit-logs',
        '/super-admin',
        '/nonexistent-route-404',
      ];
      for (const path of protectedPaths) {
        await test.step(`Verify unauthenticated ${path} redirects to /login`, async () => {
          await page.goto(path);
          await expect(page).toHaveURL(/\/login$/);
          await expect(page).toHaveTitle(/GymPulse/);
        });
      }
    });

    test('renders Obsidian Dark by default, toggles to Ivory Light, and persists across reload', async ({
      page,
      authPage,
      pageErrors: _pageErrors,
    }) => {
      await authPage.gotoLogin();
      await expect(page.locator('html')).toHaveClass(/dark/);
      await expect
        .poll(async () => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
        .toBe('rgb(10, 10, 12)');

      await authPage.toggleTheme('light');
      await expect(page.locator('html')).not.toHaveClass(/dark/);
      await expect
        .poll(async () => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
        .toBe('rgb(250, 248, 244)');

      await page.reload();
      await expect(page.locator('html')).not.toHaveClass(/dark/);

      await authPage.toggleTheme('dark');
      await expect(page.locator('html')).toHaveClass(/dark/);
    });
  });

  test.describe('Login Validation & Credential Boundary Matrix', () => {
    test('blocks empty and whitespace-only identifiers client-side without hitting /auth/login', async ({
      page,
      authPage,
      pageErrors: _pageErrors,
    }) => {
      let apiHits = 0;
      page.on('request', (req) => {
        if (req.url().includes('/api/v1/auth/login')) apiHits += 1;
      });

      await authPage.gotoLogin();
      await authPage.submitButton.click();
      await expect(page.getByText('Enter your authorized email or phone number')).toBeVisible();
      await expect(page.getByText('Password is required')).toBeVisible();

      await authPage.identifierInput.fill('  a  ');
      await authPage.submitButton.click();
      await expect(page.getByText('Enter your authorized email or phone number')).toBeVisible();
      expect(apiHits).toBe(0);
    });

    test('rejects unknown email, unknown mobile phone, and wrong password with 401 alert', async ({
      page,
      authPage,
      pageErrors: _pageErrors,
    }) => {
      await authPage.gotoLogin();

      const badAttempts: Array<[string, string, string]> = [
        ['unknown email', 'nobody@gympulse.test', 'WrongPass123'],
        ['unknown phone', '9999911111', 'WrongPass123'],
        ['valid email + wrong password', suite.owner.email, 'IncorrectPassword999'],
      ];

      for (const [label, identifier, password] of badAttempts) {
        await test.step(`Verify 401 error response for ${label}`, async () => {
          const res = await authPage.loginAndWaitForApi(identifier, password);
          expect(res.status()).toBe(401);
          await expect(page.getByText('Invalid credentials or account not authorized')).toBeVisible();
        });
      }
    });

    test('toggles password visibility cleanly between masked password and plaintext', async ({
      authPage,
      pageErrors: _pageErrors,
    }) => {
      await authPage.gotoLogin();
      await authPage.passwordInput.fill('GymPulseSecret9');
      await expect(authPage.passwordInput).toHaveAttribute('type', 'password');

      await authPage.togglePasswordButton.click();
      await expect(authPage.passwordInput).toHaveAttribute('type', 'text');

      await authPage.togglePasswordButton.click();
      await expect(authPage.passwordInput).toHaveAttribute('type', 'password');
    });

    test('authenticates with 10-digit mobile, 0-prefixed mobile, and uppercase email', async ({
      page,
      authPage,
      navShell,
      pageErrors: _pageErrors,
    }) => {
      const variants: Array<[string, string]> = [
        ['10-digit Indian phone', suite.owner.phone],
        ['0-prefixed dashed phone', INVALID_BOUNDARY_INPUTS.zeroPrefixedIndianPhone(suite.owner.phone)],
        ['uppercase email', `  ${suite.owner.email.toUpperCase()}  `],
      ];

      for (const [label, identifier] of variants) {
        await test.step(`Sign in using ${label}`, async () => {
          await authPage.gotoLogin();
          const res = await authPage.loginAndWaitForApi(identifier, suite.owner.password);
          expect(res.status()).toBe(200);
          await expect(page).toHaveURL('/');
          await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
          await navShell.signOut();
        });
      }
    });
  });

  test.describe('Authenticated History Navigation, Logout & Session Expiration', () => {
    test('navigates workspace routes with browser back/forward, hard reload, and unknown route fallback', async ({
      page,
      loginViaApi,
      navShell,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);

      await navShell.navigateToDesktop('Members');
      await expect(page).toHaveURL('/members');
      await expect(page.getByRole('heading', { name: 'Members', exact: true })).toBeVisible();

      await navShell.navigateToDesktop('Plans');
      await expect(page).toHaveURL('/plans');
      await expect(page.getByRole('heading', { name: 'Membership Plans', exact: true })).toBeVisible();

      await page.goBack();
      await expect(page).toHaveURL('/members');
      await page.goForward();
      await expect(page).toHaveURL('/plans');

      await page.reload();
      await expect(page).toHaveURL('/plans');
      await expect(page.getByRole('heading', { name: 'Membership Plans', exact: true })).toBeVisible();

      await page.goto('/does-not-exist-auth-fallback');
      await expect(page).toHaveURL('/');
      await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    });

    test('revokes active refresh session on Sign Out and blocks subsequent protected navigation', async ({
      page,
      loginViaApi,
      navShell,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();

      const logoutRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/auth/logout') && res.request().method() === 'POST',
      );
      await navShell.signOut();
      expect((await logoutRes).status()).toBe(200);

      await page.goto('/members');
      await expect(page).toHaveURL(/\/login$/);
      await page.goto('/settings');
      await expect(page).toHaveURL(/\/login$/);
    });

    test('redirects smoothly to /login when refresh token is expired (401)', async ({
      page,
      loginViaApi,
      pageErrors: _pageErrors,
    }) => {
      await loginViaApi(suite.owner.email, suite.owner.password);
      await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();

      await page.context().clearCookies();
      await page.evaluate(() => window.sessionStorage.clear());
      await page.route('**/api/v1/auth/refresh', async (route) => {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } }),
        });
      });

      await page.goto('/members');
      await expect(page).toHaveURL(/\/login$/);
    });
  });
});
