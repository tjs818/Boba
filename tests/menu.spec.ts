import { expect, test } from '@playwright/test';

test('opens the menu shell on a phone viewport', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Bubble tea menu' }),
  ).toBeVisible();
  await expect(
    page.getByText('Please order at the counter.', { exact: false }),
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('menu-375px.png') });
});
