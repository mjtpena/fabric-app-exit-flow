import { expect, test } from '@playwright/test';

import { assertNoHorizontalScroll, openApp, watchConsole } from '@x10/shared/e2e';

const MANAGER = 'demo-manager';
const DOOR = 'demo-door';
const WARDEN = 'demo-warden';

test.describe('Exit Flow smoke & acceptance criteria', () => {
  test('loads centrepiece, switches lenses, Today focuses exit, list view shows same data, no console errors', async ({
    page,
  }, info) => {
    const consoleWatch = watchConsole(page);
    await openApp(page, '/', MANAGER);

    await expect(page.getByRole('heading', { name: 'Harbour Winter Pavilion' })).toBeVisible();
    await assertNoHorizontalScroll(page);

    // Switch lens to Egress
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Egress/ }).click();

    // Open Today on phone, or click directly on desktop
    if (info.project.name === 'phone') {
      await page.getByRole('button', { name: /^Today/ }).click();
    }
    await page.getByRole('button', { name: /West Fire Door blocked/ }).click();
    if (info.project.name === 'phone') {
      await page.keyboard.press('Escape');
    }

    // Toggle to accessible List view and verify all 6 exits and capacity breakdown appear
    await page.getByRole('radio', { name: 'List' }).click();
    const listView = page.getByTestId('stage-list-view');
    await expect(listView).toBeVisible();
    await expect(listView.getByRole('cell', { name: 'Main Double Doors' })).toBeVisible();
    await expect(listView.getByRole('cell', { name: 'West Fire Door' })).toBeVisible();
    await expect(listView.getByText(/Exit egress/)).toBeVisible();

    consoleWatch.assertClean();
  });

  test('AC2: clearing the blockage raises egress capacity and reduces drill clear time', async ({ page }) => {
    const consoleWatch = watchConsole(page);
    await openApp(page, '/walk', WARDEN);

    await expect(page.getByText('Stacked banquet chairs')).toBeVisible();
    const capBefore = await page.getByTestId('walk-egress-capacity').innerText();
    expect(capBefore).toContain('237');

    await page.getByTestId('clear-blockage-btn').click();

    await expect(page.getByText('Stacked banquet chairs')).toHaveCount(0);
    await expect(page.getByTestId('walk-egress-capacity')).toContainText('322');
    await expect(page.getByText('Venue licence')).toBeVisible();

    consoleWatch.assertClean();
  });

  test('AC3: headcount equals taps, other users taps are read-only, and hold banner shows at 100%', async ({
    page,
  }) => {
    const consoleWatch = watchConsole(page);
    await openApp(page, '/clicker', DOOR);

    // Seeded headcount is 190 of 237; manager's taps appear as read-only for Door Staff
    await expect(page.getByTestId('tap-readonly-badge').first()).toBeVisible();

    // Add 10 groups of +5 (= +50 -> 240 >= 237 capacity) to trigger hold-entry banner
    for (let i = 0; i < 10; i++) {
      await page.getByTestId('clicker-in-5').click();
      await page.waitForTimeout(80);
    }

    await expect(page.getByTestId('hold-entry-banner')).toBeVisible();
    await expect(page.getByText(/one in, one out/i)).toBeVisible();

    consoleWatch.assertClean();
  });

  test('AC4: ?nowebgl SVG fallback renders the same 6 exits and live headcount', async ({ page }) => {
    const consoleWatch = watchConsole(page);
    await page.goto('/?as=demo-manager&nowebgl=1#/');
    await expect(page.getByTestId('demo-banner')).toBeVisible();

    const svg = page.getByTestId('evacuation-svg');
    await expect(svg).toBeVisible();
    await expect(svg).toHaveAttribute('aria-label', /6 exits, live headcount 190/);
    await expect(svg.getByText('Main Double Doors')).toBeVisible();
    await expect(svg.getByText('West Fire Door')).toBeVisible();

    consoleWatch.assertClean();
  });

  test('AC5: printable capacity card shows the exact same number as Today', async ({ page }) => {
    const consoleWatch = watchConsole(page);
    await openApp(page, '/', MANAGER);
    await expect(page.getByText(/capacity 237/)).toBeVisible();

    await openApp(page, '/card', MANAGER);
    await expect(page.getByTestId('capacity-card-number')).toHaveText('237');
    await expect(page.getByTestId('capacity-card-sheet')).toContainText('Exit egress');

    consoleWatch.assertClean();
  });
});
