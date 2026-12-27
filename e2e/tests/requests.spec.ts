import type { Page } from '@playwright/test';
import {
  choose,
  closeGuide,
  decide,
  enterDemo,
  expect,
  status,
  switchTo,
  test,
} from './support.js';

/** Fills in a new purchase of Ana and sends it. Returns its address. */
async function buy(page: Page, title: string, amount: string): Promise<string> {
  await page.goto('/purchases/new');
  await choose(page, 'Categoría', 'Software');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Título').fill(title);
  await page.getByLabel('Importe').fill(amount);
  await page.getByLabel('Fecha prevista de compra').fill(`${new Date().getFullYear()}-12-31`);
  await page.getByLabel('Proveedor').fill('Proveedor de prueba');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('group', { name: /^Paso 3/ })).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Enviar a aprobación' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(status(page, 'Pendiente de responsable')).toBeVisible();
  return page.url();
}

test.beforeEach(async ({ page }) => {
  await enterDemo(page);
  await closeGuide(page);
});

test('a rejected purchase is over and tells why', async ({ page }) => {
  const url = await buy(page, 'Licencia que no hace falta', '90');
  await switchTo(page, 'Carlos Martínez');
  await page.goto(url);
  await page.getByRole('button', { name: 'Rechazar', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Rechazar' }).click();
  await expect(dialog.getByText('Escribe un comentario')).toBeVisible();
  await dialog.getByLabel('Comentario').fill('Ya tenemos una.');
  await dialog.getByRole('button', { name: 'Rechazar' }).click();
  await expect(status(page, 'Rechazada')).toBeVisible();

  await switchTo(page, 'Ana García');
  await page.goto(url);
  await expect(page.getByText('Ya tenemos una.').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Seguir editando' })).toBeHidden();
});

test('who asked can call it off before it is decided', async ({ page }) => {
  await buy(page, 'Pedido por error', '50');
  await decide(page, 'Cancelar solicitud');
  await expect(status(page, 'Cancelada')).toBeVisible();
});

test('only finance can go over the budget, and has to explain it', async ({ page }) => {
  const url = await buy(page, 'Migración completa', '30000');
  await switchTo(page, 'Carlos Martínez');
  await page.goto(url);
  await decide(page, 'Aprobar');

  await switchTo(page, 'Marta Ruiz');
  await page.goto(url);
  await page.getByRole('button', { name: 'Aprobar', exact: true }).click();
  const dialog = page.getByRole('dialog');
  // 26.846 € available.
  await expect(dialog).toContainText('3.154,00');
  await dialog.getByRole('button', { name: 'Autorizar y aprobar' }).click();
  await expect(dialog.getByText('Escribe un comentario')).toBeVisible();
  await dialog.getByLabel('Comentario').fill('Aprobado por dirección para este año.');
  await dialog.getByRole('button', { name: 'Autorizar y aprobar' }).click();
  await expect(dialog).toBeHidden();

  await switchTo(page, 'Laura Fernández');
  await page.goto(url);
  await decide(page, 'Aprobar');
  await expect(status(page, 'Aprobada')).toBeVisible();
  await page.goto('/budgets');
  await expect(page.getByRole('main')).toContainText('-3.154 €');
});

test('an expense linked to its purchase does not count twice', async ({ page }) => {
  const url = await buy(page, 'Suscripción anual', '200');
  await switchTo(page, 'Carlos Martínez');
  await page.goto(url);
  await decide(page, 'Aprobar');
  await expect(status(page, 'Aprobada')).toBeVisible();
  await page.goto('/budgets');
  await expect(page.getByRole('main')).toContainText('26.646 €');

  await switchTo(page, 'Ana García');
  await page.goto('/expenses/new');
  await choose(page, 'Categoría', 'Software');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Título').fill('Factura de la suscripción');
  await page.getByLabel('Importe').fill('200');
  await page.getByLabel('Fecha del gasto').fill(new Date().toISOString().slice(0, 10));
  await page.getByLabel('Proveedor').fill('Proveedor de prueba');
  await choose(page, 'Compra aprobada', /Suscripción anual/);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('group', { name: /^Paso 3/ })).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Enviar a aprobación' }).click();
  await expect(status(page, 'Pendiente de responsable')).toBeVisible();
  const expense = page.url();

  await switchTo(page, 'Carlos Martínez');
  await page.goto(expense);
  await decide(page, 'Aprobar');
  await page.goto('/budgets');
  await expect(page.getByRole('main')).toContainText('26.646 €');
});

test('each visitor has their own company and the reset brings it back', async ({
  page,
  browser,
  extraHTTPHeaders,
}) => {
  const url = await buy(page, 'Solo mía', '75');
  const other = await browser.newPage({ extraHTTPHeaders });
  await enterDemo(other);
  await other.goto(url);
  await expect(other.getByText('No encontramos esta solicitud')).toBeVisible();
  await other.close();

  await page.getByRole('button', { name: 'Restaurar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restaurar' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.goto('/requests');
  await expect(page.getByRole('link', { name: /Portátil para desarrollo/ })).toBeVisible();
  await expect(page.getByText('Solo mía')).toBeHidden();
});
