import { expect, test } from '../fixtures/appFixtures';

test.describe('Application Navigation & Authentication Security', () => {
  test('validates public redirects, default dark/light theme, form errors, invalid login, password visibility, and forgot password', async ({
    page,
    authPage,
    pageErrors: _pageErrors,
  }) => {
    await test.step('Redirect disabled /register and protected routes to /login when unauthenticated', async () => {
      for (const route of ['/register', '/', '/members', '/super-admin', '/nonexistent-page']) {
        await page.goto(route);
        await expect(page).toHaveURL(/\/login$/);
        await expect(page).toHaveTitle(/GymPulse/);
      }
    });

    await test.step('Verify Obsidian Dark default theme and toggle to Ivory Light mode', async () => {
      await expect(page.locator('html')).toHaveClass(/dark/);
      await expect
        .poll(async () => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
        .toBe('rgb(10, 10, 12)');

      await authPage.toggleTheme('light');
      await expect(page.locator('html')).not.toHaveClass(/dark/);
      await expect
        .poll(async () => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
        .toBe('rgb(250, 248, 244)');

      await authPage.toggleTheme('dark');
      await expect(page.locator('html')).toHaveClass(/dark/);
    });

    await test.step('Enforce client-side mandatory validation without dispatching API calls on empty credentials', async () => {
      let loginApiCalled = false;
      page.on('request', (req) => {
        if (req.url().includes('/api/v1/auth/login')) loginApiCalled = true;
      });

      await authPage.submitButton.click();
      await expect(page.getByText('Enter your authorized email or phone number')).toBeVisible();
      await expect(page.getByText('Password is required')).toBeVisible();
      expect(loginApiCalled).toBe(false);
    });

    await test.step('Toggle password visibility and handle server-side invalid credentials error', async () => {
      await expect(authPage.passwordInput).toHaveAttribute('type', 'password');
      await authPage.togglePasswordButton.click();
      await expect(authPage.passwordInput).toHaveAttribute('type', 'text');
      await authPage.togglePasswordButton.click();
      await expect(authPage.passwordInput).toHaveAttribute('type', 'password');

      const badLogin = await authPage.loginAndWaitForApi('unauthorized@gym.in', 'WrongPass123');
      expect(badLogin.status()).toBe(401);
      await expect(page.getByText(/Invalid|incorrect|credentials/i)).toBeVisible();
    });

    await test.step('Validate Forgot Password OTP flow and form validations', async () => {
      await authPage.forgotPasswordLink.click();
      await expect(page).toHaveURL('/forgot-password');

      await page.getByLabel('Registered Email').fill('bad-email');
      await page.getByRole('button', { name: 'Send OTP' }).click();
      await expect(page.getByText('Enter a valid email address')).toBeVisible();

      await page.getByLabel('Registered Email').fill('owner@yourgym.in');
      const forgotResPromise = page.waitForResponse(
        (res) => res.url().includes('/api/v1/auth/forgot-password') && res.request().method() === 'POST',
      );
      await page.getByRole('button', { name: 'Send OTP' }).click();
      expect((await forgotResPromise).status()).toBe(200);

      await expect(page.getByRole('heading', { name: 'Verify email OTP' })).toBeVisible();
      await page.getByLabel('6-Digit OTP').fill('123');
      await page.getByRole('button', { name: 'Verify OTP' }).click();
      await expect(page.getByText('Enter the 6-digit OTP sent to your email')).toBeVisible();

      await page.getByLabel('6-Digit OTP').fill('123456');
      const verifyResPromise = page.waitForResponse(
        (res) => res.url().includes('/api/v1/auth/verify-reset-otp') && res.request().method() === 'POST',
      );
      await page.getByRole('button', { name: 'Verify OTP' }).click();
      expect((await verifyResPromise).status()).toBe(400);
      await expect(page.getByText(/invalid or has expired/i)).toBeVisible();

      await page.getByRole('button', { name: 'Change email' }).click();
      await page.getByRole('link', { name: 'Sign in' }).click();
      await expect(page).toHaveURL('/login');
    });
  });

  test('supports email & phone login, browser back/forward, reload persistence, unknown route fallback, logout, and session expiry', async ({
    page,
    authPage,
    navShell,
    provisionIsolatedTenant,
    loginAsOwner,
    pageErrors: _pageErrors,
  }) => {
    const tenant = await provisionIsolatedTenant({ label: 'NavAuth' });

    await test.step('Sign in via email and navigate core workspace pages with browser back/forward/reload', async () => {
      await loginAsOwner(tenant, false);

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

      // Authenticated invalid route safely redirects to /
      await page.goto('/does-not-exist-route');
      await expect(page).toHaveURL('/');
      await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    });

    await test.step('Sign out revokes access to protected routes', async () => {
      const logoutRes = page.waitForResponse(
        (res) => res.url().includes('/api/v1/auth/logout') && res.request().method() === 'POST',
      );
      await navShell.signOut();
      expect((await logoutRes).status()).toBe(200);

      await page.goto('/members');
      await expect(page).toHaveURL(/\/login$/);
    });

    await test.step('Sign in using authorized Indian mobile phone and verify clean session expiration handling', async () => {
      await authPage.gotoLogin();
      const phoneLogin = await authPage.loginAndWaitForApi(
        tenant.ownerPhone,
        tenant.initialPassword,
      );
      expect(phoneLogin.status()).toBe(200);
      await expect(page).toHaveURL('/');
      await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();

      // Simulate expired access & refresh session cookies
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
