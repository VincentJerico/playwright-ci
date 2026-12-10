import { test, expect } from '@playwright/test';

// Table-driven: each row is its own test, so the suite is big enough for sharding to matter.
const totals = [
  { qty: 1, price: '100', code: '', total: 'PHP 100.00' },
  { qty: 2, price: '100', code: '', total: 'PHP 200.00' },
  { qty: 3, price: '19.99', code: '', total: 'PHP 59.97' },
  { qty: 99, price: '1', code: '', total: 'PHP 99.00' },
  { qty: 1, price: '0', code: '', total: 'PHP 0.00' },
  { qty: 1, price: '100', code: 'SAVE10', total: 'PHP 90.00' },
  { qty: 4, price: '25', code: 'save10', total: 'PHP 90.00' },
  { qty: 1, price: '100', code: 'HALF', total: 'PHP 50.00' },
  { qty: 3, price: '33.33', code: 'HALF', total: 'PHP 50.00' },
  { qty: 7, price: '0.01', code: '', total: 'PHP 0.07' },
  { qty: 10, price: '9.95', code: 'SAVE10', total: 'PHP 89.55' },
  { qty: 2, price: '0.05', code: 'HALF', total: 'PHP 0.05' },
  { qty: 50, price: '2.5', code: '', total: 'PHP 125.00' },
  { qty: 1, price: '1234.56', code: '', total: 'PHP 1234.56' },
  { qty: 12, price: '12', code: ' half ', total: 'PHP 72.00' },
  { qty: 5, price: '0.2', code: 'SAVE10', total: 'PHP 0.90' },
];

const errors = [
  { qty: '0', price: '100', code: '', error: 'Quantity must be a whole number from 1 to 99.' },
  { qty: '100', price: '100', code: '', error: 'Quantity must be a whole number from 1 to 99.' },
  { qty: '1.5', price: '100', code: '', error: 'Quantity must be a whole number from 1 to 99.' },
  { qty: '1', price: '-1', code: '', error: 'Unit price must be 0 or more.' },
  { qty: '1', price: '100', code: 'FREE', error: 'Unknown discount code: FREE' },
  { qty: '1', price: '100', code: 'save 10', error: 'Unknown discount code: SAVE 10' },
];

async function fill(page, { qty, price, code }) {
  await page.goto('/');
  // Bypass the browser's own number validation so the page's checks are what's tested.
  await page.locator('#order').evaluate((form) => (form.noValidate = true));
  await page.getByLabel('Quantity').fill(String(qty));
  await page.getByLabel('Unit price (PHP)').fill(price);
  await page.getByLabel('Discount code').fill(code);
  await page.getByRole('button', { name: 'Calculate' }).click();
}

for (const row of totals) {
  test(`${row.qty} x ${row.price} ${row.code.trim() || '(no code)'} = ${row.total}`, async ({
    page,
  }) => {
    await fill(page, row);
    await expect(page.getByRole('status')).toHaveText(`Total: ${row.total}`);
    await expect(page.getByRole('alert')).toBeEmpty();
  });
}

for (const row of errors) {
  test(`rejects qty=${row.qty} price=${row.price} code="${row.code}"`, async ({ page }) => {
    await fill(page, row);
    await expect(page.getByRole('alert')).toHaveText(row.error);
    await expect(page.getByRole('status')).toBeEmpty();
  });
}

test('Enter in a field submits the form @smoke', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Quantity').fill('2');
  await page.getByLabel('Quantity').press('Enter');
  await expect(page.getByRole('status')).toHaveText('Total: PHP 200.00');
});

test('every field has a visible label @smoke', async ({ page }) => {
  await page.goto('/');
  for (const name of ['Quantity', 'Unit price (PHP)', 'Discount code']) {
    await expect(page.getByLabel(name)).toBeVisible();
  }
});
