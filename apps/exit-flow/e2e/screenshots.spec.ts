/**
 * Captures the 6 high-signal redesign screenshots into docs/redesign/.
 * Run: SCREENSHOTS=1 npx playwright test e2e/screenshots.spec.ts
 */
import { test } from '@playwright/test';

import { openApp } from '@x10/shared/e2e';

const MANAGER = 'demo-manager';

test.describe('Exit Flow screenshots', () => {
  test('desktop-light-stage', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS || info.project.name !== 'desktop');
    await page.emulateMedia({ colorScheme: 'light' });
    await openApp(page, '/', MANAGER);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(700);
    await page.screenshot({ path: 'docs/redesign/desktop-light-stage.png' });
  });

  test('desktop-dark-stage', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS || info.project.name !== 'desktop');
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page, '/', MANAGER);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(700);
    await page.screenshot({ path: 'docs/redesign/desktop-dark-stage.png' });
  });

  test('desktop-lens', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS || info.project.name !== 'desktop');
    await page.emulateMedia({ colorScheme: 'light' });
    await openApp(page, '/', MANAGER);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Egress/ }).click();
    await page.getByTestId('stage-drill-toggle').click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: 'docs/redesign/desktop-lens.png' });
  });

  test('desktop-tool', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS || info.project.name !== 'desktop');
    await page.emulateMedia({ colorScheme: 'light' });
    await openApp(page, '/walk', 'demo-warden');
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'docs/redesign/desktop-tool.png', fullPage: true });
  });

  test('phone-light-stage', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS || info.project.name !== 'phone');
    await page.emulateMedia({ colorScheme: 'light' });
    await openApp(page, '/', MANAGER);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(700);
    await page.screenshot({ path: 'docs/redesign/phone-light-stage.png' });
  });

  test('phone-dark-stage', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS || info.project.name !== 'phone');
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page, '/', MANAGER);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(700);
    await page.screenshot({ path: 'docs/redesign/phone-dark-stage.png' });
  });
});
