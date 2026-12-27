import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { apiEnv, COMPANY } from '../environment.js';
import { choose, expect, test } from './support.js';

const run = promisify(execFile);

/** As when a company signs up: somebody runs the command and sends the link. */
async function createCompany(adminEmail: string): Promise<string> {
  const { stdout } = await run(
    process.execPath,
    [
      'dist/cli/create-organization.js',
      ...['--name', 'Talleres Roble', '--admin-name', 'Irene Soto', '--admin-email', adminEmail],
    ],
    { cwd: '../apps/api', env: { ...process.env, ...apiEnv(COMPANY) } },
  );
  return stdout.match(/https?:\S+/)?.[0] ?? '';
}

test('a company starts, invites somebody and both can sign in', async ({
  page,
  browser,
  extraHTTPHeaders,
}) => {
  const id = randomUUID();
  const admin = { email: `irene-${id}@example.test`, password: randomUUID() };
  await page.goto(await createCompany(admin.email));
  await page.getByLabel('Contraseña', { exact: true }).fill(admin.password);
  await page.getByLabel('Repite la contraseña').fill(admin.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Hola, Irene' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Demo' })).toHaveCount(0);

  await page.goto('/settings/users');
  await page.getByRole('button', { name: /^Invitar/ }).click();
  await page.getByLabel('Nombre').fill('Pau Vidal');
  await page.getByLabel('Correo').fill(`pau-${id}@example.test`);
  await choose(page, 'Rol', /^Empleado/);
  await page.getByRole('button', { name: 'Crear invitación' }).click();
  const link = await page.getByLabel('Enlace para Pau Vidal').inputValue();

  const other = await browser.newPage({ extraHTTPHeaders });
  await other.goto(link);
  const password = randomUUID();
  await other.getByLabel('Contraseña', { exact: true }).fill(password);
  await other.getByLabel('Repite la contraseña').fill(password);
  await other.getByRole('button', { name: 'Entrar' }).click();
  await expect(other.getByRole('heading', { name: 'Hola, Pau' })).toBeVisible();
  // The link works once.
  await other.context().clearCookies();
  await other.goto('/login');
  await other.goto(link);
  await expect(other.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible();
  await other.close();

  await page.context().clearCookies();
  await page.goto('/budgets');
  await page.getByLabel('Correo').fill(admin.email);
  await page.getByLabel('Contraseña').fill('no-es-esta');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('El correo o la contraseña no son correctos.')).toBeVisible();
  await page.getByLabel('Contraseña').fill(admin.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  // Back to the page that was asked for.
  await expect(page).toHaveURL('/budgets');
});
