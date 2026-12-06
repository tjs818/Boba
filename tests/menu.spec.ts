import { expect, test } from '@playwright/test';

test('reviews and saves a customised order on a phone', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Counter' })).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Find your cup.' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Customise' })).toHaveCount(5);
  await expect(page.getByRole('region', { name: 'Drinks' })).toBeVisible();
  await expect(page.locator('.drink-art .cup')).toHaveCount(5);
  await page.screenshot({ path: testInfo.outputPath('menu-375px.png') });
  await page
    .getByRole('article')
    .filter({ hasText: 'Classic Milk Tea' })
    .getByRole('button')
    .click();
  await page.getByRole('radio', { name: /^Large/ }).check();
  await page.getByRole('radio', { name: 'Less sugar' }).check();
  await page.getByRole('radio', { name: 'Less ice' }).check();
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
  const confirmation = page.getByText(/^#\d+$/);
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
