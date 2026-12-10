import { expect, type Page } from '@playwright/test';

export class NavigationShell {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async navigateToDesktop(label: string) {
    await this.page.getByRole('link', { name: label }).first().click();
  }

  async signOut() {
    const signOutBtn = this.page.getByRole('button', { name: 'Sign out' }).first();
    const moreBtn = this.page.getByRole('button', { name: 'More' });
    await signOutBtn.or(moreBtn).first().waitFor({ state: 'visible' });

    if (await signOutBtn.isVisible()) {
      await signOutBtn.click();
    } else {
      await moreBtn.click();
      await this.page.getByRole('button', { name: 'Sign Out' }).click();
    }
    await expect(this.page).toHaveURL('/login');
  }

  async openMobileMoreSheet() {
    await this.page.getByRole('button', { name: 'More' }).click();
    await expect(this.page.getByRole('button', { name: 'Sign Out' })).toBeVisible();
  }

  async openTabletDrawer() {
    await this.page.getByRole('button', { name: 'Open navigation menu' }).click();
  }

  async verifyNoHorizontalOverflow(contextLabel: string) {
    const hasOverflow = await this.page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(hasOverflow, `Unexpected horizontal overflow on ${contextLabel}`).toBe(false);
  }
}
