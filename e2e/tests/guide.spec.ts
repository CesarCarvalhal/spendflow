import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { decide, enterDemo, status, test } from './support.js';

const step = (page: Page) => page.getByRole('region', { name: 'Paso de la guía' });
const start = (page: Page, title: string) =>
  page.getByRole('button', { name: `Empezar: ${title}` }).click();

// Following only what the guide says, as a visitor would.
test('buys a laptop, from the draft to the committed budget', async ({ page }) => {
  await enterDemo(page);
  await start(page, 'Comprar un portátil de 1.400 €');
  await expect(step(page)).toContainText('Paso 1 de 4');
  await page.getByRole('link', { name: 'Seguir editando' }).click();
  // What a draft already has is not asked again: it opens in the second step.
  for (const number of [3, 4]) {
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('group', { name: `Paso ${number} de 4` })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Enviar a aprobación' }).click();

  for (const [index, name] of ['Carlos', 'Marta', 'Laura'].entries()) {
    await expect(step(page)).toContainText(`Paso ${index + 2} de 4`);
    await step(page)
      .getByRole('button', { name: `Seguir como ${name}` })
      .click();
    await decide(page, 'Aprobar');
  }
  await expect(step(page)).toContainText('Recorrido completado');
  await expect(status(page, 'Aprobada')).toBeVisible();

  await step(page).getByRole('link', { name: 'Ver presupuestos' }).click();
  // 26.846 € before the purchase.
  await expect(page.getByRole('main')).toContainText('25.446 €');
});

test('approves a travel expense', async ({ page }) => {
  await enterDemo(page);
  await start(page, 'Aprobar un gasto de viaje');
  const receipt = page.waitForEvent('download');
  await page.getByRole('link', { name: 'recibo-taxi.pdf' }).click();
  expect((await receipt).suggestedFilename()).toBe('recibo-taxi.pdf');
  await decide(page, 'Aprobar');
  await expect(step(page)).toContainText('Recorrido completado');
});

test('corrects a returned request with the missing invoice', async ({ page }) => {
  await enterDemo(page);
  await start(page, 'Corregir una solicitud devuelta');
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Descargar factura de ejemplo' }).click();
  const invoice = await (await download).path();

  await page.getByRole('link', { name: 'Corregir y reenviar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Factura o recibo' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'factura-hotel.pdf',
    mimeType: 'application/pdf',
    buffer: await readFile(invoice),
  });
  await expect(page.getByRole('button', { name: 'Quitar factura-hotel.pdf' })).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Enviar a aprobación' }).click();

  await step(page).getByRole('button', { name: 'Seguir como Carlos' }).click();
  await decide(page, 'Aprobar');
  await expect(step(page)).toContainText('Recorrido completado');
});
