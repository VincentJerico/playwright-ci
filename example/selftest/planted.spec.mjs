import { test, expect } from '@playwright/test';

// A real assertion that is wrong on purpose: the total for 2 x 100 is 200, not 300.
test('planted failure @failing', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Quantity').fill('2');
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(page.getByRole('status')).toHaveText('Total: PHP 300.00', { timeout: 2000 });
});

// Fails on the first attempt and passes on the retry: exactly what "flaky" means to Playwright.
test('planted flaky test @flaky', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Calculate' }).click();
  const expected = testInfo.retry === 0 ? 'Total: PHP 999.00' : 'Total: PHP 100.00';
  await expect(page.getByRole('status')).toHaveText(expected, { timeout: 2000 });
});
