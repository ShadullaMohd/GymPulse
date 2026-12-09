import { expect, type Locator, type Page } from '@playwright/test';

export class AuthPage {
  readonly page: Page;
  readonly identifierInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly togglePasswordButton: Locator;
  readonly forgotPasswordLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.identifierInput = page.getByLabel('Email or Phone Number', { exact: true });
    this.passwordInput = page.getByLabel('Password', { exact: true });
    this.submitButton = page.locator('button[type="submit"]');
    this.togglePasswordButton = page.getByRole('button', { name: /Show password|Hide password/ });
    this.forgotPasswordLink = page.getByRole('link', { name: 'Forgot password?' });
  }

  async gotoLogin() {
    await this.page.goto('/login');
    await expect(this.page.getByRole('heading', { name: 'Sign in to GymPulse' })).toBeVisible();
  }

  async login(identifier: string, password: string) {
    await this.identifierInput.fill(identifier);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }

  async loginAndWaitForApi(identifier: string, password: string) {
    const responsePromise = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/auth/login') && res.request().method() === 'POST',
    );
    await this.login(identifier, password);
    return responsePromise;
  }

  async submitForgotPassword(email: string) {
    await this.forgotPasswordLink.click();
    await expect(this.page).toHaveURL('/forgot-password');
    await this.page.getByLabel('Registered Email').fill(email);
    const responsePromise = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/auth/forgot-password') && res.request().method() === 'POST',
    );
    await this.page.getByRole('button', { name: 'Send Reset Link' }).click();
    return responsePromise;
  }

  async toggleTheme(target: 'light' | 'dark') {
    const label = target === 'light' ? 'Switch to light mode' : 'Switch to dark mode';
    await this.page.getByRole('button', { name: label }).click();
  }
}
