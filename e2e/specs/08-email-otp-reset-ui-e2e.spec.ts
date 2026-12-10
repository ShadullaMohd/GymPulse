import { expect, test } from '../fixtures/appFixtures';

test.describe('Email OTP Password Reset End-to-End Flow', () => {
  test.describe('Step 1: Email Submission & Mailer Resilience', () => {
    test('shares 3-step progress UI between /forgot-password and /reset-password and validates email', async ({
      page,
      authPage,
      pageErrors: _pageErrors,
    }) => {
      await page.goto('/reset-password');
      await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
      await expect(page.getByLabel('Password reset progress')).toBeVisible();

      await authPage.gotoLogin();
      await authPage.forgotPasswordLink.click();
      await expect(page).toHaveURL('/forgot-password');

      await page.getByLabel('Registered Email').fill('not-an-email');
      await page.getByRole('button', { name: 'Send OTP' }).click();
      await expect(page.getByText('Enter a valid email address')).toBeVisible();
    });

    test('displays graceful 503 EMAIL_NOT_CONFIGURED error alert and advances to Step 2 upon 200', async ({
      page,
      pageErrors: _pageErrors,
    }) => {
      let failSend = true;
      await page.route('**/api/v1/auth/forgot-password', async (route) => {
        if (failSend) {
          await route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({
              success: false,
              error: {
                code: 'EMAIL_NOT_CONFIGURED',
                message: 'Email delivery service is not configured yet.',
              },
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { sent: true, expiresInMinutes: 10 } }),
        });
      });

      await page.goto('/forgot-password');
      await page.getByLabel('Registered Email').fill('coach.vikram@gympulse.in');
      await page.getByRole('button', { name: 'Send OTP' }).click();
      await expect(page.getByRole('alert')).toHaveText(/not configured yet/i);

      failSend = false;
      await page.getByRole('button', { name: 'Send OTP' }).click();
      await expect(page.getByRole('heading', { name: 'Verify email OTP' })).toBeVisible();
      await expect(page.getByText('coach.vikram@gympulse.in').first()).toBeVisible();
    });
  });

  test.describe('Step 2: OTP Numeric Mask, Cooldown & Verification Guards', () => {
    test('strips alphabetic chars from OTP input, checks 6-digit validation, and preserves email via Change email', async ({
      page,
      pageErrors: _pageErrors,
    }) => {
      await page.route('**/api/v1/auth/forgot-password', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { sent: true, expiresInMinutes: 10 } }),
        });
      });

      await page.goto('/forgot-password');
      await page.getByLabel('Registered Email').fill('owner.mask@gympulse.in');
      await page.getByRole('button', { name: 'Send OTP' }).click();
      await expect(page.getByRole('heading', { name: 'Verify email OTP' })).toBeVisible();

      const otpInput = page.getByLabel('6-Digit OTP');
      await otpInput.fill('9a8b7c');
      await expect(otpInput).toHaveValue('987');

      await page.getByRole('button', { name: 'Verify OTP' }).click();
      await expect(page.getByText('Enter the 6-digit OTP sent to your email')).toBeVisible();

      await page.getByRole('button', { name: 'Change email' }).click();
      await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
      await expect(page.getByLabel('Registered Email')).toHaveValue('owner.mask@gympulse.in');
    });

    test('enforces Resend OTP 30s cooldown, handles 400 wrong OTP error, and advances on valid OTP', async ({
      page,
      pageErrors: _pageErrors,
    }) => {
      await page.route('**/api/v1/auth/forgot-password', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { sent: true, expiresInMinutes: 10 } }),
        });
      });

      let accept = false;
      await page.route('**/api/v1/auth/verify-reset-otp', async (route) => {
        const body = route.request().postDataJSON() as { email: string; otp: string };
        if (!accept || body.otp !== '654321') {
          await route.fulfill({
            status: 400,
            contentType: 'application/json',
            body: JSON.stringify({
              success: false,
              error: { code: 'BAD_REQUEST', message: 'Invalid OTP code. Please check your email and try again.' },
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: { verified: true, verificationToken: 'e2e-verified-otp-jwt-token-123456' },
          }),
        });
      });

      await page.goto('/forgot-password');
      await page.getByLabel('Registered Email').fill('owner.verify@gympulse.in');
      await page.getByRole('button', { name: 'Send OTP' }).click();

      await expect(page.getByRole('button', { name: /Resend OTP in \d+s/i })).toBeDisabled();

      await page.getByLabel('6-Digit OTP').fill('111111');
      await page.getByRole('button', { name: 'Verify OTP' }).click();
      await expect(page.getByRole('alert')).toHaveText(/Invalid OTP code/i);

      accept = true;
      await page.getByLabel('6-Digit OTP').fill('654321');
      await page.getByRole('button', { name: 'Verify OTP' }).click();
      await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
    });
  });

  test.describe('Step 3: Password Policy, Mobile Parity & Reset Completion', () => {
    async function advanceToStep3(page: import('@playwright/test').Page) {
      await page.route('**/api/v1/auth/forgot-password', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { sent: true, expiresInMinutes: 10 } }),
        });
      });
      await page.route('**/api/v1/auth/verify-reset-otp', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: { verified: true, verificationToken: 'e2e-verified-otp-jwt-token-123456' },
          }),
        });
      });
      await page.goto('/forgot-password');
      await page.getByLabel('Registered Email').fill('step3.user@gympulse.in');
      await page.getByRole('button', { name: 'Send OTP' }).click();
      await page.getByLabel('6-Digit OTP').fill('482915');
      await page.getByRole('button', { name: 'Verify OTP' }).click();
      await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
    }

    test('validates strong password policy, confirm mismatch, and independent show/hide toggles', async ({
      page,
      pageErrors: _pageErrors,
    }) => {
      await advanceToStep3(page);

      const newPw = page.getByLabel('New Password', { exact: true });
      const confirmPw = page.getByLabel('Confirm New Password', { exact: true });

      await expect(newPw).toHaveAttribute('type', 'password');
      await expect(confirmPw).toHaveAttribute('type', 'password');
      await page.getByRole('button', { name: 'Show password' }).click();
      await page.getByRole('button', { name: 'Show confirm password' }).click();
      await expect(newPw).toHaveAttribute('type', 'text');
      await expect(confirmPw).toHaveAttribute('type', 'text');

      await newPw.fill('short');
      await confirmPw.fill('short');
      await page.getByRole('button', { name: 'Change Password' }).click();
      await expect(page.getByText('Password must be at least 8 characters')).toBeVisible();

      await newPw.fill('StrongGym2026');
      await confirmPw.fill('OtherGym2026');
      await page.getByRole('button', { name: 'Change Password' }).click();
      await expect(page.getByText('Passwords do not match')).toBeVisible();
    });

    test('completes password change at 320px mobile width, toggles dark/light themes, and redirects to /login', async ({
      page,
      authPage,
      navShell,
      pageErrors: _pageErrors,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await advanceToStep3(page);
      await navShell.verifyNoHorizontalOverflow('/forgot-password Step 3 (320px)');

      await page.route('**/api/v1/auth/reset-password', async (route) => {
        const body = route.request().postDataJSON() as {
          verificationToken: string;
          newPassword: string;
        };
        expect(body).toEqual({
          verificationToken: 'e2e-verified-otp-jwt-token-123456',
          newPassword: 'StrongGym2026',
        });
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { reset: true } }),
        });
      });

      await page.getByLabel('New Password', { exact: true }).fill('StrongGym2026');
      await page.getByLabel('Confirm New Password', { exact: true }).fill('StrongGym2026');
      await page.getByRole('button', { name: 'Change Password' }).click();

      await expect(page).toHaveURL('/login');
      await expect(page.getByRole('heading', { name: 'Sign in to GymPulse' })).toBeVisible();

      await authPage.toggleTheme('light');
      await expect(page.locator('html')).not.toHaveClass(/dark/);
      await authPage.toggleTheme('dark');
    });
  });
});
