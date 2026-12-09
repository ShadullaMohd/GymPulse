import { expect, test } from '@playwright/test';

test.describe('FitLedger End-to-End Commercial Workflows & Responsive QA', () => {
  test('enforces invite-only Super Admin provisioning, phone/email login, per-gym feature flags, core gym ops, and responsive layouts', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    const ts = Date.now();
    const uniqueEmail = `e2e_${ts}@fitledger.in`;
    const uniquePhone = `981${String(ts).slice(-7)}`;

    // 1. Public /register is disabled & redirects to /login; verify default Dark Mode + toggle
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/register');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect
      .poll(async () => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
      .toBe('rgb(11, 17, 28)');

    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await expect
      .poll(async () => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
      .toBe('rgb(247, 248, 250)');
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect
      .poll(async () => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
      .toBe('rgb(11, 17, 28)');

    // 2. Super Admin signs in and provisions a new gym + authorized owner
    await page.fill('#identifier', 'e2e-admin@fitledger.in');
    await page.fill('#password', 'SuperAdmin2026');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL('/super-admin');
    await expect(page.getByRole('heading', { name: 'Platform Overview' })).toBeVisible();

    await page.getByRole('button', { name: 'Provision Gym & Owner' }).click();
    await page.fill('#saOwnerName', 'Kiran Deshpande');
    await page.fill('#saPassword', 'FitLedger2026');
    await page.fill('#saOwnerEmail', uniqueEmail);
    await page.fill('#saOwnerPhone', uniquePhone);
    await page.fill('#saGymName', 'Apex Barbell Club');
    await page.fill('#saCity', 'Pune');
    await page.click('div[role="dialog"] button:has-text("Create Gym & Grant Access")');

    // Lands on Gym Control Plane page; disable WhatsApp Automation for this gym
    await expect(page).toHaveURL(/\/super-admin\/gyms\/.+/);
    const waFeatureCard = page.locator('[data-feature="whatsapp"]');
    await expect(waFeatureCard).toBeVisible();
    await waFeatureCard.getByRole('button', { name: 'Disable Feature' }).click();
    await expect(waFeatureCard.getByText('Disabled', { exact: true })).toBeVisible();

    // Sign out of Super Admin
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL('/login');

    // 3. Provisioned Gym Owner signs in using their authorized mobile number
    await page.fill('#identifier', uniquePhone);
    await page.fill('#password', 'FitLedger2026');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    // Verify disabled WhatsApp feature is hidden in navigation AND blocked via direct URL
    await expect(page.getByRole('link', { name: 'WhatsApp' })).toHaveCount(0);
    await page.goto('/whatsapp');
    await expect(page).toHaveURL('/');

    // 4. Create a member
    await page.goto('/members');
    await page.getByRole('button', { name: 'Add Member' }).first().click();
    await page.fill('#fullName', 'Rhea Kapoor');
    await page.fill('#phone', '9820112233');
    await page.fill('#email', 'rhea.kapoor@example.in');
    await page.click('button:has-text("Create Member")');

    await expect(page).toHaveURL(/\/members\/.+/);
    await expect(page.getByRole('heading', { name: 'Rhea Kapoor' })).toBeVisible();

    // 5. Assign membership with partial payment (Rs 500 on Rs 1,500 Monthly)
    await page.getByRole('button', { name: 'Assign First Plan' }).click();
    await page.fill('#assignPayAmt', '500');
    await page.click('div[role="dialog"] button:has-text("Assign Membership")');

    await expect(page.getByText('Partial').first()).toBeVisible();
    await expect(page.getByText(/₹1,000/).first()).toBeVisible();

    // 6. Record remaining payment on Payments page
    await page.goto('/payments');
    await page.getByRole('button', { name: 'Record Payment' }).first().click();
    await page.click('div[role="dialog"] button:has-text("Record Payment")');
    await expect(page.locator('table').getByText('Rhea Kapoor').first()).toBeVisible();

    // 7. Verify Dashboard KPI reflects real database stats
    await page.goto('/');
    await expect(page.getByText('Total Members')).toBeVisible();
    await expect(page.getByText('₹1,500').first()).toBeVisible();

    // 8. Renew membership from Expiries -> Active tab
    await page.goto('/expiries');
    await page.getByRole('tab', { name: /Active/i }).click();
    await expect(page.locator('table').getByText('Rhea Kapoor').first()).toBeVisible();
    await page.locator('table').getByRole('button', { name: 'Renew' }).first().click();
    await page.click('div[role="dialog"] button:has-text("Confirm Renewal")');

    // 9. Generate Daily Report
    await page.goto('/reports');
    await expect(page.getByText('Collected Today')).toBeVisible();
    await expect(page.getByText('Rhea Kapoor').first()).toBeVisible();

    // 10. Verify PWA manifest, service worker, icons, Install Now flow, and responsive layouts
    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.display).toBe('standalone');
    expect(manifest.short_name).toBe('GymPulse');

    const swRes = await page.request.get('/sw.js');
    expect(swRes.status()).toBe(200);

    const viewports = [
      { width: 1440, height: 900, name: 'desktop' },
      { width: 1024, height: 768, name: 'laptop' },
      { width: 768, height: 1024, name: 'tablet' },
      { width: 375, height: 812, name: 'mobile' },
      { width: 320, height: 640, name: 'small-mobile' },
    ];

    const mobileRoutes = ['/', '/members', '/expiries', '/payments', '/reports', '/settings'];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const routesToCheck = vp.width <= 375 ? mobileRoutes : ['/', '/members'];
      for (const route of routesToCheck) {
        await page.goto(route);
        await expect(page.locator('h1').first()).toBeVisible();
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2,
        );
        expect(hasOverflow, `Horizontal overflow on ${route} at ${vp.name}`).toBe(false);
      }
    }

    // Verify mobile bottom nav and Install Now sheet on 320px/375px
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();
    await page.getByRole('button', { name: 'Install Now' }).first().click();
    await expect(page.getByRole('heading', { name: 'Install GymPulse App' })).toBeVisible();
    await page.getByRole('button', { name: 'Got It' }).click();

    expect(consoleErrors).toEqual([]);
  });
});
