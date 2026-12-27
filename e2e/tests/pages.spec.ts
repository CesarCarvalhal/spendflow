import type { Page } from '@playwright/test';
import { closeGuide, enterDemo, expect, switchTo, test } from './support.js';

const PAGES = [
  '/',
  '/requests',
  '/requests/pending',
  '/purchases',
  '/purchases/new',
  '/expenses',
  '/expenses/new',
  '/budgets',
  '/team',
  '/settings',
  '/settings/users',
  '/settings/categories',
  '/settings/forms',
  '/settings/approval-rules',
  '/settings/approval-rules/new',
  '/settings/audit',
];

async function expectNoOverflow(page: Page): Promise<void> {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBe(0);
}

test('every page has a title, one main heading and fits the screen', async ({ page }) => {
  await enterDemo(page);
  await closeGuide(page);
  await switchTo(page, 'Laura Fernández');
  for (const path of PAGES) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page).toHaveTitle(/ · SpendFlow$/);
      await expect(page.getByRole('main')).toBeVisible();
      await expectNoOverflow(page);
    });
  }
});

test('says why it takes long when the server is waking up', async ({ page }) => {
  let wakeUp = () => {};
  const awake = new Promise<void>((resolve) => (wakeUp = resolve));
  await page.route('**/api/v1/config', async (route) => {
    await awake;
    await route.continue();
  });
  await page.goto('/');
  await expect(page.getByText('El servidor se está despertando')).toBeVisible();
  wakeUp();
  await expect(page.getByRole('button', { name: 'Entrar en la demo' })).toBeVisible();
});

test('an employee neither sees nor opens what is not theirs', async ({ page }) => {
  await enterDemo(page);
  await closeGuide(page);
  await expect(page.getByRole('link', { name: 'Configuración' })).toHaveCount(0);
  for (const path of ['/settings', '/settings/users', '/requests/pending']) {
    await page.goto(path);
    await expect(page.getByText('No tienes acceso a esta sección')).toBeVisible();
  }
  await page.goto('/no-existe');
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
});
