import { expect, test } from '@playwright/test';

test('reviews and saves a customised order on a phone', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Bubble tea menu' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add cup' })).toHaveCount(5);
  await page.screenshot({ path: testInfo.outputPath('menu-375px.png') });
  await page
    .getByRole('article')
    .filter({ hasText: 'Classic Milk Tea' })
    .getByRole('button')
    .click();
  await page.getByLabel('Size').selectOption('Large');
  await page
    .getByRole('combobox', { name: /^Sugar/ })
    .selectOption('Less sugar');
  await page.getByLabel('Ice').selectOption('Less ice');
  await page.getByLabel('Brown sugar pearls', { exact: false }).check();
  await page.getByLabel('Coffee jelly', { exact: false }).check();
  await page.getByRole('button', { name: 'Add to order' }).click();
  await page
    .getByRole('article')
    .filter({ hasText: 'Brown Sugar Milk Tea' })
    .getByRole('button')
    .click();
  await page.getByRole('button', { name: 'Add to order' }).click();
  await page.getByRole('button', { name: 'Review order' }).click();
  await expect(page.getByText('RM24.80')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('review-375px.png') });
  await page.getByRole('button', { name: 'Submit order' }).click();
  const confirmation = page.getByRole('heading', { name: /^Order \d+$/ });
  await expect(confirmation).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('confirmation-375px.png'),
  });
  const order = await confirmation.textContent();
  await page.reload();
  await expect(confirmation).toHaveText(order ?? '');
  await expect(page.getByText('RM24.80')).toBeVisible();
});

test('shows a sign-in form before counter access', async ({ page }) => {
  await page.goto('/counter');
  await expect(page.getByRole('heading', { name: 'Counter' })).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByText('Submitted orders')).toHaveCount(0);
});
