import { test, expect } from '@playwright/test';

test('calculates a total', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Quantity').fill('3');
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(page.getByRole('status')).toHaveText('Total: PHP 300.00');
});

test('applies a discount code', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Discount code').fill('HALF');
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(page.getByRole('status')).toHaveText('Total: PHP 50.00');
});
