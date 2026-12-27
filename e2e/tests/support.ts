import { randomInt } from 'node:crypto';
import { expect, type Page, test as base } from '@playwright/test';

/** Answers that a page asks for knowing they may come: who is signed in, for instance. */
const EXPECTED = /the server responded with a status of 4\d\d/;

export const test = base.extend<{ watchErrors: void }>({
  extraHTTPHeaders: async ({}, use) => {
    const address = Array.from({ length: 4 }, () => randomInt(1, 255)).join('.');
    await use({ 'x-forwarded-for': address });
  },
  /** Any error in the console fails the test, including what the security policy blocks. */
  watchErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error' && !EXPECTED.test(message.text())) {
          errors.push(message.text());
        }
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export type Person = 'Ana García' | 'Carlos Martínez' | 'Marta Ruiz' | 'Laura Fernández';

export async function enterDemo(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar en la demo' }).click();
  await expect(page.getByRole('dialog', { name: '¿Qué quieres probar?' })).toBeVisible();
}

export async function closeGuide(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
}

export async function switchTo(page: Page, person: Person): Promise<void> {
  await page.getByLabel('Cambiar de persona').click();
  await page.getByRole('option', { name: person }).click();
  const [firstName] = person.split(' ');
  await expect(page.getByRole('heading', { name: `Hola, ${firstName}` })).toBeVisible();
}

/** Opens the dialog of a decision, writes the comment if there is one and confirms. */
export async function decide(
  page: Page,
  action: string,
  { comment, confirm = action }: { comment?: string; confirm?: string } = {},
): Promise<void> {
  await page.getByRole('button', { name: action, exact: true }).click();
  const dialog = page.getByRole('dialog');
  if (comment) await dialog.getByLabel('Comentario').fill(comment);
  await dialog.getByRole('button', { name: confirm, exact: true }).click();
  await expect(dialog).toBeHidden();
}

export async function choose(page: Page, label: string | RegExp, option: string | RegExp) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
}

export const status = (page: Page, text: string) =>
  page.getByRole('main').getByText(text, { exact: true }).first();
