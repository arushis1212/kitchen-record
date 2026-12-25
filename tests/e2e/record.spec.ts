import { expect, test } from '@playwright/test';
import { answer } from '../fake-city';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2026-12-25T12:00:00');
  await page.route(/^https:\/\/data\./, (route) => route.fulfill({ json: answer(route.request().url()), headers: { 'access-control-allow-origin': '*' } }));
});

test('from a name to what to know before you go', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('searchbox').fill('momo');
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('link', { name: /Tara's Momo/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Tara's Momo");
  await expect(page.getByText('Inspectors closed it on Mar 10, 2026 and let it reopen on Mar 20, 2026.')).toBeVisible();
  await page.getByLabel('Already ate here? Pick the day').fill('2026-03-07');
  await expect(page.getByText('3 days after you ate here, inspectors closed it.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('3 days after you ate here, inspectors closed it.')).toBeVisible();
});

test('no page scrolls sideways or logs an error', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  for (const path of ['/', '/#/search?q=momo', '/#/place/nyc/900?ate=2026-03-07', '/#/nowhere']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBe(0);
  }
  expect(errors).toEqual([]);
});
